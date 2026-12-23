import { expect, test } from "bun:test";
import { joinUrl, REVEAL_MS } from "../shared/booking";
import { emailKey } from "../shared/knock";
import { setJoin, yesJob } from "./booking";
import { setPrefs } from "./digest";
import { sendYes } from "./email";
import { getStatus, writeKnock } from "./knocks";
import { listHistory } from "./my-doors";
import { listInbox, answerKnock, undoKnock } from "./inbox";
import { fakeDb } from "./testdb";

const O = { userId: "u", orgId: "o" } as Parameters<typeof answerKnock>[1];
const NOW = 1_000_000;
const LATER = NOW + REVEAL_MS;

const setup = async (shareEmail?: boolean, ownerEmail = "owner@x.com") => {
  const t = await fakeDb();
  t.sqlite.run(`INSERT INTO orgs (id,name,created_at) VALUES ('o','o',1);
    INSERT INTO people (id,email,email_hash,handle,created_at) VALUES ('p','${ownerEmail}','h','akash',1);
    INSERT INTO users (id,org_id,person_id,role,created_at) VALUES ('u','o','p','owner',1);
    INSERT INTO doors (id,org_id,owner_user_id,slug,kind,template,fields_json,window_days,status,created_at) VALUES ('d','o','u','job','post','referral','[]',7,'open',1);`);
  const k = await writeKnock(t.db, { orgId: "o", doorId: "d", windowDays: 7, email: "s@x.com", key: emailKey("s@x.com"), message: "hi", answers: [], proof: "", source: "bio", shareEmail }, NOW - 1000);
  return { ...t, ...k };
};

test("a Yes shows the sender's email only after Undo has closed, and only with consent", async () => {
  const t = await setup(true);
  expect((await listInbox(t.db, O, NOW))[0]!.shares).toBe(true);
  expect(JSON.stringify(await listInbox(t.db, O, NOW))).not.toContain("s@x.com");
  await answerKnock(t.db, O, t.id, { answer: "yes", note: "see https://evil.co" }, NOW);
  expect((await listHistory(t.db, O, NOW + 1))[0]!.email).toBeUndefined();
  expect((await getStatus(t.db, t.token, NOW + 1))!.result).toBeNull();
  expect((await listHistory(t.db, O, LATER))[0]).toMatchObject({ email: "s@x.com", note: "see [link removed]" });
  expect((await getStatus(t.db, t.token, LATER))!.result).toMatchObject({ note: "see [link removed]", shared: true, email: null });
  expect(await listHistory(t.db, { ...O, userId: "other" }, LATER)).toEqual([]);

  const old = await setup();
  await answerKnock(old.db, O, old.id, { answer: "yes" }, NOW);
  expect((await listHistory(old.db, O, LATER))[0]!.email).toBeUndefined();

  for (const answer of ["no", "later"] as const) {
    const n = await setup(true);
    await answerKnock(n.db, O, n.id, { answer }, NOW);
    expect((await listHistory(n.db, O, LATER))[0]!.email).toBeUndefined();
  }
  const u = await setup(true);
  await answerKnock(u.db, O, u.id, { answer: "yes" }, NOW);
  await undoKnock(u.db, O, u.id, NOW + 1000);
  expect((await getStatus(u.db, u.token, LATER))!.result).toBeNull();
});

test("the owner's email goes out only when they turn sharing on and it is real", async () => {
  for (const [on, email, want] of [[false, "owner@x.com", null], [true, "owner@x.com", "owner@x.com"], [true, "1@anon.doorbell.invalid", null]] as const) {
    const t = await setup(true, email);
    if (on) await setPrefs(t.db, "p", { share: true });
    expect(await setJoin(t.db, O, "d", "https://testflight.apple.com/join/abc")).toBe(true);
    await answerKnock(t.db, O, t.id, { answer: "yes" }, NOW);
    const job = (await yesJob(t.db, O, t.id, NOW))!;
    expect(job).toMatchObject({ kind: "join", url: "https://testflight.apple.com/join/abc", replyTo: want, shared: true });
    let body = "";
    await sendYes({ RESEND_API_KEY: "k", EMAIL_FROM: "d@d.dev" }, { ...job, who: "Akash" }, (async (_: unknown, i: RequestInit) => ((body = i.body as string), new Response("{}"))) as typeof fetch);
    expect(JSON.parse(body).reply_to).toBe(want ?? undefined);
    expect(JSON.parse(body).text).toContain("Join here: https://testflight.apple.com/join/abc");
  }
});

test("join links are limited to exact hosts", () => {
  expect(joinUrl("https://play.google.com/apps/testing/a.b")).toBe("https://play.google.com/apps/testing/a.b");
  for (const bad of ["http://testflight.apple.com/x", "https://testflight.apple.com.evil.co/x", "https://evil.co/?https://testflight.apple.com", "https://a@testflight.apple.com/x", "https://sites.google.com/x"]) {
    expect(joinUrl(bad)).toBeNull();
  }
});
