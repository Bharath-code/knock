import { expect, test } from "bun:test";
import { closeExpired } from "./expire";
import { answerKnock, closeRest, listInbox, ownerDoorIds } from "./inbox";
import { listDoors, listHistory, setDoorOpen } from "./my-doors";
import { dueReminders, REMIND_MS } from "./reminders";
import { purgeClosed } from "./retention";
import { runSteps } from "./steps";
import { fakeDb } from "./testdb";

const NOW = Date.UTC(2026, 11, 22, 9);
const DAY = 86_400_000;
const O = { userId: "u", orgId: "o" };

const setup = async () => {
  const t = await fakeDb();
  t.sqlite.run(`PRAGMA foreign_keys = ON;`);
  t.sqlite.run(`INSERT INTO orgs VALUES ('o','o','free',1),('o2','o2','free',1);
    INSERT INTO people (id,email,email_hash,handle,display_name,created_at) VALUES ('p','owner@x.com','h','riya','Riya',1),('q','other@x.com','h9','zed','Zed',1),('s1','a@x','h1',NULL,NULL,1),('s2','b@x','h2',NULL,NULL,1);
    INSERT INTO users VALUES ('u','o','p','owner',1),('v','o2','q','owner',1);
    INSERT INTO doors (id,org_id,owner_user_id,slug,kind,template,post_text,fields_json,created_at) VALUES ('d','o','u','hiring','post','referral','Hiring a Go engineer','[]',1),('e','o2','v','other','post','referral','x','[]',1);`);
  for (const [id, who] of [["a", "s1"], ["b", "s2"]])
    t.sqlite.run(`INSERT INTO knocks (id,org_id,door_id,person_id,answers_json,status,token_hash,consent_at,source,created_at,expires_at) VALUES (?,'o','d',?,?,'new',?,1,'bio',?,?)`, [id!, who!, JSON.stringify({ message: `msg ${id}` }), `t${id}`, NOW, NOW + 7 * DAY]);
  return t;
};

test("closing a door keeps waiting knocks answerable, and only its owner can do it", async () => {
  const { db } = await setup();
  expect(await setDoorOpen(db, O, "e", false, NOW)).toBe(false);
  expect(await setDoorOpen(db, O, "d", false, NOW)).toBe(true);
  expect(await ownerDoorIds(db, O)).toEqual([]);
  expect(await listDoors(db, O, NOW)).toMatchObject([{ doorId: "d", name: "Hiring a Go engineer", path: "/d/riya/hiring", open: false, waiting: 2 }]);
  expect(await listInbox(db, O, NOW)).toHaveLength(2);
  expect(await answerKnock(db, O, "a", { answer: "yes" }, NOW)).toBe(true);
  expect((await closeExpired(db, null, NOW + 8 * DAY)).map((x) => x.to)).toEqual(["b@x"]);
  expect((await listHistory(db, O)).map((h) => h.answer)).toEqual(["expired", "yes"]);
  expect(await setDoorOpen(db, O, "d", true, NOW)).toBe(true);
  expect((await listDoors(db, O, NOW))[0]).toMatchObject({ open: true, waiting: 0 });
});

test("a short close keeps the promised Not now reminder; a month closed drops it", async () => {
  const { db, sqlite } = await setup();
  await answerKnock(db, O, "a", { answer: "later" }, NOW);
  await setDoorOpen(db, O, "d", false, NOW + DAY);
  await purgeClosed(db, NOW + 2 * DAY);
  await setDoorOpen(db, O, "d", true, NOW + 3 * DAY);
  const due = NOW + REMIND_MS + DAY;
  await purgeClosed(db, due);
  expect((await dueReminders(db, due)).map((r) => r.to)).toEqual(["a@x"]);
  sqlite.run("UPDATE reminders SET sent_at = NULL");
  await setDoorOpen(db, O, "d", false, due - 31 * DAY);
  await purgeClosed(db, due);
  expect(sqlite.query("SELECT COUNT(*) n FROM reminders").get()).toEqual({ n: 0 });
});

test("history shows the owner's answered and expired knocks, newest first, without sender emails", async () => {
  const { db, sqlite } = await setup();
  await answerKnock(db, O, "a", { answer: "no", note: "Full" }, NOW);
  await closeRest(db, O, NOW + 1);
  expect((await listHistory(db, O)).map((h) => [h.id, h.answer, h.message])).toEqual([["b", "no", "msg b"], ["a", "no", "msg a"]]);
  sqlite.run("DELETE FROM decisions WHERE knock_id = 'b'; UPDATE knocks SET status = 'expired' WHERE id = 'b'; INSERT INTO decisions VALUES ('x','o','b',NULL,'expired',NULL,NULL,5)");
  expect((await listHistory(db, O)).map((h) => h.answer)).toEqual(["no", "expired"]);
  expect(JSON.stringify(await listHistory(db, O))).not.toContain("@x");
  sqlite.run("UPDATE decisions SET answer = 'pass' WHERE knock_id = 'a'");
  expect((await listHistory(db, O)).map((h) => h.answer)).toEqual(["pass", "expired"]);
  expect(await listHistory(db, { userId: "v", orgId: "o2" })).toEqual([]);
});

test("a failing cron step doesn't stop the ones after it, and the run still fails", async () => {
  const ran: string[] = [];
  const run = runSteps([["one", async () => { throw new Error("boom"); }], ["two", async () => ran.push("two")]]);
  expect(run).rejects.toThrow("cron steps failed: one");
  await run.catch(() => {});
  expect(ran).toEqual(["two"]);
});
