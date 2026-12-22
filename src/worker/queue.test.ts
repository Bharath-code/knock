import { Database } from "bun:sqlite";
import { expect, mock, test } from "bun:test";
import { fakeDb } from "./testdb";

mock.module("cloudflare:workers", () => ({ DurableObject: class { constructor(public ctx: unknown, public env: unknown) {} } }));

test("the queue sends one new-knock email, retries a failed send, and re-queues inside the hour", async () => {
  const { default: worker } = await import("./index");
  const { db, sqlite } = await fakeDb();
  const now = Date.now();
  sqlite.run(`INSERT INTO orgs VALUES ('o','o','free',1);
    INSERT INTO people (id,email,email_hash,created_at) VALUES ('p','owner@x.com','h',1),('s1','a@x','h1',1),('s2','b@x','h2',1);
    INSERT INTO users VALUES ('u','o','p','owner',1);
    INSERT INTO doors (id,org_id,owner_user_id,slug,kind,template,fields_json,created_at) VALUES ('d','o','u','hiring','referral','referral','[]',1);`);
  const knock = (id: string, who: string, at: number) =>
    sqlite.run(`INSERT INTO knocks (id,org_id,door_id,person_id,answers_json,status,token_hash,consent_at,source,created_at,expires_at) VALUES (?,'o','d',?,'{"message":"hi"}','new',?,1,'bio',?,?)`, [id, who, `t${id}`, at, now + 86_400_000]);
  knock("a", "s1", now - 1000);

  const queued: { body: unknown; delay?: number }[] = [];
  const env = { DB: db, PUBLIC_ORIGIN: "https://door.test", RESEND_API_KEY: "k", EMAIL_FROM: "a@b.c", JOBS: { send: async (body: unknown, o?: { delaySeconds?: number }) => { queued.push({ body, delay: o?.delaySeconds }); } } };
  const run = async (knockId: string) => {
    let did = "";
    const message = { body: { type: "alert", knockId }, attempts: 1, ack: () => { did = "ack"; }, retry: () => { did = "retry"; } };
    await worker.queue({ queue: "q", messages: [message] } as never, env as never);
    return did;
  };
  const mails: { subject: string; text: string }[] = [];
  const real = globalThis.fetch;
  let up = false;
  globalThis.fetch = (async (_u: string, i: RequestInit) => { if (!up) return new Response("", { status: 500 }); mails.push(JSON.parse(i.body as string)); return new Response("{}"); }) as unknown as typeof fetch;
  try {
    expect(await run("a")).toBe("retry");
    up = true;
    expect([await run("a"), await run("a")]).toEqual(["ack", "ack"]);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.text).toMatch(/https:\/\/door\.test\/u\/[0-9a-f]{32}\/alerts/);
    knock("b", "s2", Date.now() + 1000);
    expect(await run("b")).toBe("ack");
    expect(mails).toHaveLength(1);
    expect(queued).toEqual([{ body: { type: "alert", knockId: "b" }, delay: expect.any(Number) }]);
    expect(queued[0]!.delay).toBeGreaterThan(3500);
  } finally {
    globalThis.fetch = real;
  }
});

test("a knock through the door queues its alert a minute later", async () => {
  const { Door } = await import("./door");
  const { db, sqlite } = await fakeDb();
  sqlite.run(`INSERT INTO orgs VALUES ('o','o','free',1);
    INSERT INTO people (id,email,email_hash,created_at) VALUES ('p','owner@x.com','h',1);
    INSERT INTO users VALUES ('u','o','p','owner',1);
    INSERT INTO doors (id,org_id,owner_user_id,slug,kind,template,fields_json,created_at) VALUES ('d','o','u','hiring','referral','referral','[]',1);`);
  const own = new Database(":memory:");
  const exec = (q: string, ...b: never[]) => { const rows = own.query(q).all(...b); return { toArray: () => rows }; };
  const ctx = { id: { name: "d" }, storage: { sql: { exec }, setAlarm: async () => {}, deleteAlarm: async () => {} }, getWebSockets: () => [] };
  const sent: unknown[] = [];
  const door = new Door(ctx as never, { DB: db, JOBS: { send: async (body: unknown, o?: unknown) => { sent.push([body, o]); } } } as never);
  const r = await door.knock({ orgId: "o", doorId: "d", windowDays: 7, email: "a@x.com", key: "a@x.com", message: "hi", answers: [], proof: "", source: "bio" }, "1.1.1.1");
  if (!r.ok) throw new Error(r.reason);
  expect(sent).toContainEqual([{ type: "alert", knockId: r.id }, { delaySeconds: 60 }]);
});
