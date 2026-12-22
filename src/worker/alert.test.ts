import { expect, test } from "bun:test";
import { ALERT_GAP, alertsOff, planAlert, releaseAlert } from "./alert";
import { alertsOn, digestOn, setPrefs } from "./digest";
import { sendNewKnock } from "./email";
import { fakeDb } from "./testdb";

const NOW = Date.UTC(2026, 11, 22, 9);
const MIN = 60_000;

const setup = async () => {
  const t = await fakeDb();
  t.sqlite.run(`INSERT INTO orgs VALUES ('o','o','free',1);
    INSERT INTO people (id,email,email_hash,created_at) VALUES ('p','owner@x.com','h',1),('anon','x@anon.doorbell.invalid','ha',1),('s1','a@x','h1',1),('s2','b@x','h2',1),('s3','c@x','h3',1),('s4','d@x','h4',1);
    INSERT INTO users VALUES ('u','o','p','owner',1),('ua','o','anon','owner',1);
    INSERT INTO doors (id,org_id,owner_user_id,slug,kind,template,fields_json,created_at) VALUES ('d','o','u','hiring','referral','referral','[]',1),('da','o','ua','profile','profile','profile','[]',1);`);
  const knock = (id: string, person: string, at: number, x: { spam?: number; status?: string; door?: string } = {}) =>
    t.sqlite.run(`INSERT INTO knocks (id,org_id,door_id,person_id,answers_json,spam,status,token_hash,consent_at,source,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,1,'bio',?,?)`,
      [id, "o", x.door ?? "d", person, JSON.stringify({ message: `hi ${id} https://evil.co` }), x.spam ?? 0, x.status ?? "new", `t${id}`, at, NOW + 7 * 24 * 60 * MIN]);
  return { ...t, knock };
};

test("one email covers every unseen knock, then later knocks wait out the hour", async () => {
  const { db, knock } = await setup();
  knock("a", "s1", NOW - 2 * MIN);
  knock("b", "s2", NOW - MIN);
  knock("junk", "s4", NOW - MIN, { spam: 1 });
  const p = await planAlert(db, "a", NOW);
  if (p.do !== "send") throw new Error(p.do);
  expect(p.alert).toMatchObject({ to: "owner@x.com", n: 2 });
  expect(p.alert.top[0]!.excerpt).toBe("hi a [link removed]");
  expect(await planAlert(db, "b", NOW + 1)).toEqual({ do: "skip" });
  knock("c", "s3", NOW + 10 * MIN);
  expect(await planAlert(db, "c", NOW + 11 * MIN)).toEqual({ do: "wait", seconds: 49 * 60 });
  expect((await planAlert(db, "c", NOW + ALERT_GAP)).do).toBe("send");
});

test("no email once seen, for spam, without a real address, or when switched off", async () => {
  const { db, knock } = await setup();
  knock("seen", "s1", NOW, { status: "seen" });
  knock("spam", "s2", NOW, { spam: 1 });
  knock("anon", "s1", NOW, { door: "da" });
  knock("ok", "s3", NOW);
  for (const id of ["seen", "spam", "anon", "missing"]) expect(await planAlert(db, id, NOW)).toEqual({ do: "skip" });
  await setPrefs(db, "p", { alerts: false });
  expect(await planAlert(db, "ok", NOW)).toEqual({ do: "skip" });
});

test("a failed send gives the hour back, so the retry sends", async () => {
  const { db, knock } = await setup();
  knock("a", "s1", NOW);
  const p = await planAlert(db, "a", NOW + MIN);
  if (p.do !== "send") throw new Error(p.do);
  await releaseAlert(db, p.alert);
  expect((await planAlert(db, "a", NOW + 2 * MIN)).do).toBe("send");
});

test("the alert switch and the digest switch are independent", async () => {
  const { db, sqlite } = await setup();
  await setPrefs(db, "p", { digest: false });
  expect(await alertsOn(db, "p")).toBe(true);
  const { t } = sqlite.query("SELECT unsub_token AS t FROM notification_prefs").get() as { t: string };
  await setPrefs(db, "p", { digest: true });
  expect(await alertsOff(db, t)).toBe(true);
  expect(await alertsOff(db, "nope")).toBe(false);
  expect([await alertsOn(db, "p"), await digestOn(db, "p")]).toEqual([false, true]);
});

test("the subject never carries sender text and the email has a one-click opt-out", async () => {
  let sent: { subject: string; text: string; html: string; headers: Record<string, string> } | undefined;
  const fetcher = (async (_u: string, i: RequestInit) => { sent = JSON.parse(i.body as string); return new Response("{}"); }) as unknown as typeof fetch;
  const off = "https://x.test/u/abc/alerts";
  const r = { to: "o@x.com", n: 1, top: [{ door: "hiring", fit: 4, excerpt: "win at evil.co" }], inbox: "https://x.test/app", off };
  expect(await sendNewKnock({ RESEND_API_KEY: "k", EMAIL_FROM: "a@b.c" }, r, fetcher)).toBe("sent");
  expect(sent!.subject).toBe("Someone knocked on your door");
  expect(sent!.text).not.toContain("evil.co");
  expect(sent!.html).not.toContain("evil.co");
  expect(sent!.headers["List-Unsubscribe"]).toBe(`<${off}>`);
});
