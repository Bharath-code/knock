import { expect, test } from "bun:test";
import { Hono } from "hono";
import { securityHeaders } from "./headers";

const app = new Hono()
  .use(securityHeaders)
  .get("/", (c) => c.text("ok"))
  .get("/token", (c) => {
    c.header("referrer-policy", "no-referrer");
    return c.text("ok");
  });

test("pages can't be framed and keep a referrer policy that sends Origin", async () => {
  const h = (await app.request("/")).headers;
  expect(h.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(h.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  expect(h.get("cross-origin-resource-policy")).toBeNull();
});

test("a stricter policy on token pages survives", async () => {
  expect((await app.request("/token")).headers.get("referrer-policy")).toBe("no-referrer");
});
