import type { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { keyAction, NOTE_MAX, popUndo, pushUndo, safeProof, sortCards, swipeAnswer, type InboxCard } from "../shared/inbox";
import { bookingUrl } from "../shared/booking";
import { closureMessage } from "../shared/closure";
import { parseCodes } from "../shared/codes";
import { closeExpired, nextExpiry } from "./expire";
import { closeJob, knockTemplate, stillAnswered } from "./closure";
import { getBooking, setBooking, stillYes, yesJob } from "./booking";
import { addCodes, codeFor, decryptCode, encryptCode, pools, yesCode } from "./codes";
import { fakeDb } from "./testdb";
import { answerKnock, closeRest, listInbox, undoKnock } from "./inbox";

const seed = (s: Database, now: number) => {
  s.run(`INSERT INTO orgs VALUES ('o','o','free',1); INSERT INTO people (id,email,email_hash,created_at) VALUES ('p','p@x','h',1),('s1','a@x','h1',1),('s2','b@x','h2',1),('s3','c@x','h3',1);
    INSERT INTO users VALUES ('u','o','p','owner',1); INSERT INTO doors (id,org_id,owner_user_id,slug,kind,template,fields_json,created_at) VALUES ('d','o','u','profile','profile','profile','[]',1);
    INSERT INTO door_stats (door_id,org_id,updated_at) VALUES ('d','o',1); INSERT INTO person_stats (person_id,updated_at) VALUES ('s1',1),('s2',1),('s3',1);`);
  const k = (id: string, p: string, fit: number | null, at: number) =>
    s.run(`INSERT INTO knocks (id,org_id,door_id,person_id,answers_json,fit,token_hash,consent_at,source,created_at,expires_at) VALUES ('${id}','o','d','${p}','{"message":"hi","answers":[]}',${fit},'t${id}',1,'bio',${at},${now + 1e6})`);
  k("low", "s1", 2, 10); k("none", "s2", null, 5); k("high", "s3", 5, 20);
};
const owner = { userId: "u", orgId: "o" };

test("inbox sorts by fit then oldest, unscored last", async () => {
  const { db, sqlite } = await fakeDb();
  seed(sqlite, Date.now());
  expect((await listInbox(db, owner)).map((c) => c.id)).toEqual(["high", "low", "none"]);
});

test("answer removes the card once; undo within 5 s restores it, later does not", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  expect(await answerKnock(db, owner, "high", { answer: "yes" }, now)).toBe(true);
  expect(await answerKnock(db, owner, "high", { answer: "no" }, now)).toBe(false);
  expect((await listInbox(db, owner, now)).map((c) => c.id)).toEqual(["low", "none"]);
  expect(sqlite.query("SELECT answered_in_window n FROM door_stats").get()).toEqual({ n: 1 });
  expect(await undoKnock(db, owner, "high", now + 6_000)).toBe(false);
  expect(await undoKnock(db, owner, "high", now + 1_000)).toBe(true);
  expect((await listInbox(db, owner, now)).map((c) => c.id)).toEqual(["high", "low", "none"]);
  expect(sqlite.query("SELECT answered_in_window n FROM door_stats").get()).toEqual({ n: 0 });
  expect(await answerKnock(db, { userId: "other", orgId: "o" }, "low", { answer: "no" }, now)).toBe(false);
});

test("answering a second card keeps the first undoable within its own window, newest first", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  expect(await answerKnock(db, owner, "high", { answer: "yes" }, now)).toBe(true);
  expect(await answerKnock(db, owner, "low", { answer: "no" }, now + 3_000)).toBe(true);
  expect(await undoKnock(db, owner, "low", now + 4_000)).toBe(true);
  expect(await undoKnock(db, owner, "high", now + 4_500)).toBe(true);
  expect((await listInbox(db, owner, now)).map((c) => c.id)).toEqual(["high", "low", "none"]);
});

test("undo stack keeps each answer for its own 5 s and pops the newest first", () => {
  let s = pushUndo([], "a", 0);
  s = pushUndo(s, "b", 3_000);
  expect(s.map((e) => e.item)).toEqual(["a", "b"]);
  const mid = popUndo(s, 4_000);
  expect([mid.entry?.item, mid.rest.map((e) => e.item)]).toEqual(["b", ["a"]]);
  const late = popUndo(s, 6_000);
  expect([late.entry?.item, late.rest]).toEqual(["b", []]);
  expect(popUndo(s, 9_000).entry).toBeNull();
  expect(pushUndo(s, "c", 6_000).map((e) => e.item)).toEqual(["b", "c"]);
});

test("swipe and key maps", () => {
  expect([swipeAnswer(120, 10), swipeAnswer(-120, 10), swipeAnswer(5, -120), swipeAnswer(5, 120), swipeAnswer(20, 20)]).toEqual(["yes", "no", "later", null, null]);
  expect([keyAction("J"), keyAction("y"), keyAction("u"), keyAction("x")]).toEqual([{ type: "move", by: 1 }, { type: "answer", answer: "yes" }, { type: "undo" }, null]);
});

test("proof links allow only http and https", () => {
  expect([safeProof("https://github.com/a"), safeProof("javascript:alert(1)"), safeProof("data:text/html,x"), safeProof(null)]).toEqual(["https://github.com/a", null, null, null]);
});

test("reason and note are stored with the decision", async () => {
  const { db, sqlite } = await fakeDb();
  seed(sqlite, Date.now());
  await answerKnock(db, owner, "low", { answer: "no", reason: "stage", note: "Maybe next year" });
  expect(sqlite.query("SELECT reason_code r, note n FROM decisions WHERE knock_id = 'low'").get()).toEqual({ r: "stage", n: "Maybe next year" });
});

test("close the rest answers every open knock once, logs one audit row, and cannot be undone", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  await answerKnock(db, owner, "high", { answer: "yes" }, now - 60_000);
  const closed = await closeRest(db, owner, now);
  expect(closed.map((c) => c.to).sort()).toEqual(["a@x", "b@x"]);
  expect(await listInbox(db, owner, now)).toEqual([]);
  expect(sqlite.query("SELECT COUNT(*) n FROM decisions WHERE reason_code = 'bulk'").get()).toEqual({ n: 2 });
  expect(sqlite.query("SELECT action, target FROM audit_log WHERE action LIKE 'inbox.close%'").all()).toEqual([{ action: "inbox.close_rest", target: "2 knocks" }]);
  expect(sqlite.query("SELECT answered_in_window n FROM door_stats").get()).toEqual({ n: 3 });
  expect(await undoKnock(db, owner, "low", now + 1_000)).toBe(false);
  expect(await closeRest(db, owner, now + 2_000)).toEqual([]);
  expect(sqlite.query("SELECT COUNT(*) n FROM audit_log WHERE action LIKE 'inbox.close%'").get()).toEqual({ n: 1 });
});

test("client sort matches the server order", () => {
  const c = (id: string, fit: number | null, createdAt: number) => ({ id, fit, createdAt }) as InboxCard;
  expect(sortCards([c("none", null, 1), c("low", 2, 5), c("high-new", 5, 9), c("high-old", 5, 3)]).map((x) => x.id)).toEqual(["high-old", "high-new", "low", "none"]);
});

test("booking links must be https on cal.com or calendly.com", () => {
  const ok = ["https://cal.com/x", "https://app.cal.com/x/15", "https://calendly.com/x", " https://calendly.com/x/30min "];
  const bad = ["http://cal.com/x", "javascript:alert(1)", "https://calendly.com.evil.com/x", "https://evilcal.com/x", "https://user:pw@cal.com/x", "cal.com/x", "", null];
  expect(ok.map(bookingUrl).every(Boolean)).toBe(true);
  expect(bad.map(bookingUrl)).toEqual(bad.map(() => null));
});

test("yes job carries the booking link and is skipped after undo or a re-answer", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  expect(await setBooking(db, owner, "https://cal.com/akash/15")).toBe(true);
  expect(await getBooking(db, owner)).toBe("https://cal.com/akash/15");
  await answerKnock(db, owner, "high", { answer: "yes", note: "Happy to chat" }, now);
  expect(await yesJob(db, owner, "high", now)).toEqual({ type: "yes", to: "c@x", note: "Happy to chat", url: "https://cal.com/akash/15", kind: "booking", replyTo: null, shared: false, knockId: "high", at: now });
  expect(await stillYes(db, "high", now)).toBe(true);
  await undoKnock(db, owner, "high", now + 1_000);
  expect(await stillYes(db, "high", now)).toBe(false);
  await answerKnock(db, owner, "high", { answer: "yes" }, now + 2_000);
  expect(await stillYes(db, "high", now)).toBe(false);
  expect(await stillYes(db, "high", now + 2_000)).toBe(true);
  expect(await yesJob(db, owner, "low", now)).toBeNull();
  await setBooking(db, owner, null);
  expect(await getBooking(db, owner)).toBeNull();
});

const KEY = Buffer.alloc(32, 7).toString("base64");

test("codes parse from paste or CSV, dedupe, and reject odd characters", () => {
  expect(parseCodes("ABCD1\nabcd2, ABCD1;wxyz-3").codes).toEqual(["ABCD1", "abcd2", "wxyz-3"]);
  expect(parseCodes('Code\r\n"ABCD1"\r\nEFGH2').codes).toEqual(["ABCD1", "EFGH2"]);
  expect(parseCodes("ABCD1\nhttps://evil.co/x\nab\nOK 12").bad).toEqual(["https://evil.co/x", "ab", "OK 12"]);
});

test("codes are encrypted at rest with a fresh IV, and need the right key", async () => {
  const a = await encryptCode(KEY, "BETA-1234");
  expect(a).not.toContain("BETA");
  expect(a).not.toBe(await encryptCode(KEY, "BETA-1234"));
  expect(await decryptCode(KEY, a)).toBe("BETA-1234");
  expect(decryptCode(Buffer.alloc(32, 9).toString("base64"), a)).rejects.toThrow();
});

test("uploading dedupes per door and the pool status reports counts only", async () => {
  const { db, sqlite } = await fakeDb();
  seed(sqlite, Date.now());
  expect(await addCodes(db, KEY, "d", "o", ["AAAA1", "BBBB2"])).toEqual({ added: 2, skipped: 0 });
  expect(await addCodes(db, KEY, "d", "o", ["BBBB2", "CCCC3"])).toEqual({ added: 1, skipped: 1 });
  expect(await pools(db, owner)).toEqual([{ doorId: "d", slug: "profile", free: 3, total: 3, join: null }]);
  sqlite.run("INSERT INTO doors (id,org_id,owner_user_id,slug,kind,template,fields_json,created_at) VALUES ('e','o','u','empty','post','beta','[]',2)");
  const p = await pools(db, owner);
  expect(p.find((x) => x.doorId === "e")).toEqual({ doorId: "e", slug: "empty", free: 0, total: 0, join: null });
  expect(JSON.stringify(p)).not.toMatch(/AAAA1|code_enc/);
  expect(sqlite.query("SELECT code_enc FROM codes").all().some((r) => JSON.stringify(r).includes("AAAA1"))).toBe(false);
});

test("each Yes gets exactly one unused code; an empty pool and No answers do not", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  expect(await yesCode(db, "high")).toBe("none");
  await addCodes(db, KEY, "d", "o", ["ONLY-1"]);
  await answerKnock(db, owner, "none", { answer: "no" }, now);
  expect((await pools(db, owner))[0]!.free).toBe(1);
  await answerKnock(db, owner, "high", { answer: "yes" }, now);
  await answerKnock(db, owner, "low", { answer: "yes" }, now);
  expect([await yesCode(db, "high"), await yesCode(db, "low")]).toEqual(["assigned", "empty"]);
  expect([await codeFor(db, KEY, "high"), await codeFor(db, KEY, "low"), await codeFor(db, KEY, "none")]).toEqual(["ONLY-1", null, null]);
  expect(await codeFor(db, undefined, "high")).toBeNull();
});

test("undo releases the code, and a repeat Yes takes it again; a taken code stays taken", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  await addCodes(db, KEY, "d", "o", ["ONLY-1"]);
  await answerKnock(db, owner, "high", { answer: "yes" }, now);
  expect(await undoKnock(db, owner, "high", now + 1_000)).toBe(true);
  expect((await pools(db, owner))[0]!.free).toBe(1);
  await answerKnock(db, owner, "low", { answer: "yes" }, now + 2_000);
  expect(await codeFor(db, KEY, "low")).toBe("ONLY-1");
  expect(await undoKnock(db, owner, "low", now + 9_000)).toBe(false);
  expect((await pools(db, owner))[0]!.free).toBe(0);
  sqlite.run("DELETE FROM knocks WHERE id = 'low'");
  expect((await pools(db, owner))[0]!.free).toBe(0);
});

test("every template has a kind default for No and Not now, and unknown templates fall back", () => {
  for (const t of ["referral", "beta", "gig", "profile"]) {
    for (const a of ["no", "later"] as const) {
      const m = closureMessage(t, a);
      expect(m.length).toBeGreaterThan(40);
      expect(m.length).toBeLessThanOrEqual(NOTE_MAX);
      expect(m).not.toMatch(/https?:|www\./);
    }
    expect(closureMessage(t, "no")).not.toBe(closureMessage(t, "later"));
  }
  expect(closureMessage("mystery", "no")).toBe(closureMessage("profile", "no"));
});

test("a closure job carries the stored message and is skipped after undo; only the owner sees the template", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  expect(await knockTemplate(db, owner, "high")).toBe("profile");
  expect(await knockTemplate(db, { userId: "other", orgId: "o" }, "high")).toBeNull();
  await answerKnock(db, owner, "high", { answer: "no", note: closureMessage("profile", "no") }, now);
  await answerKnock(db, owner, "low", { answer: "later", note: "Custom words" }, now);
  expect(await closeJob(db, owner, "high", now)).toMatchObject({ to: "c@x", later: false, message: closureMessage("profile", "no") });
  expect(await closeJob(db, owner, "low", now)).toMatchObject({ to: "a@x", later: true, message: "Custom words" });
  expect(await closeJob(db, owner, "none", now)).toBeNull();
  expect(await stillAnswered(db, "high", now)).toBe(true);
  await undoKnock(db, owner, "high", now + 1_000);
  expect(await stillAnswered(db, "high", now)).toBe(false);
});

test("expiry closes only open knocks past their window, counts them as unanswered, and runs once", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  sqlite.run("UPDATE people SET handle = 'akash', display_name = 'Akash' WHERE id = 'p'");
  sqlite.run(`UPDATE knocks SET expires_at = ${now - 1} WHERE id IN ('low', 'none')`);
  await answerKnock(db, owner, "high", { answer: "yes" }, now - 10_000);
  sqlite.run(`UPDATE knocks SET expires_at = ${now - 1} WHERE id = 'high'`);
  expect(await nextExpiry(db, "d")).toBe(now - 1);
  const closed = await closeExpired(db, "d", now);
  expect(closed.map((c) => c.to).sort()).toEqual(["a@x", "b@x"]);
  expect(closed.every((c) => c.who === "Akash")).toBe(true);
  expect(sqlite.query("SELECT id, status FROM knocks ORDER BY id").all()).toEqual([
    { id: "high", status: "answered" }, { id: "low", status: "expired" }, { id: "none", status: "expired" },
  ]);
  expect(sqlite.query("SELECT answer, note, actor_user_id a FROM decisions WHERE answer = 'expired'").all()).toEqual([
    { answer: "expired", note: "They didn't get to it", a: null }, { answer: "expired", note: "They didn't get to it", a: null },
  ]);
  expect(sqlite.query("SELECT answered_in_window n FROM door_stats").get()).toEqual({ n: 1 });
  expect(await closeExpired(db, "d", now)).toEqual([]);
  expect(await nextExpiry(db, "d")).toBeNull();
  expect(await listInbox(db, owner, now)).toEqual([]);
});

test("expiry is scoped to its door, a sweep covers every door, and an answer in time wins", async () => {
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  seed(sqlite, now);
  sqlite.run(`INSERT INTO doors (id,org_id,owner_user_id,slug,kind,template,fields_json,created_at) VALUES ('e','o','u','other','post','beta','[]',2)`);
  sqlite.run(`UPDATE knocks SET door_id = 'e' WHERE id = 'none'`);
  sqlite.run(`UPDATE knocks SET expires_at = ${now - 1}`);
  expect((await closeExpired(db, "e", now)).length).toBe(1);
  expect(sqlite.query("SELECT status FROM knocks WHERE id = 'low'").get()).toEqual({ status: "new" });
  expect(await answerKnock(db, owner, "low", { answer: "yes" }, now)).toBe(false);
  expect((await closeExpired(db, null, now)).length).toBe(2);
  expect(sqlite.query("SELECT COUNT(*) n FROM knocks WHERE status = 'expired'").get()).toEqual({ n: 3 });
  sqlite.run(`INSERT INTO knocks (id,org_id,door_id,person_id,answers_json,token_hash,consent_at,source,created_at,expires_at) VALUES ('late','o','d','p','{}','tl',1,'bio',1,${now + 5_000})`);
  expect(await answerKnock(db, owner, "late", { answer: "no" }, now)).toBe(true);
  expect(await closeExpired(db, null, now + 10_000)).toEqual([]);
});

test("moment time is whole minutes, never under one", async () => {
  const { minutesTaken, MOMENT_MIN } = await import("../shared/inbox");
  expect(minutesTaken(5_000)).toBe(1);
  expect(minutesTaken(95_000)).toBe(2);
  expect(minutesTaken(3_600_000)).toBe(60);
  expect(MOMENT_MIN).toBe(3);
});
