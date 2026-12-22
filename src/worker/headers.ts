import type { MiddlewareHandler } from "hono";

const HEADERS = {
  "content-security-policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "strict-transport-security": "max-age=15552000",
  "referrer-policy": "strict-origin-when-cross-origin",
};

// Not hono's secureHeaders: its no-referrer default sends Origin: null and breaks sameOrigin, and its CORP default blocks embedded badges.
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  if (c.res.status === 101) return;
  for (const [k, v] of Object.entries(HEADERS)) if (!c.res.headers.has(k)) c.header(k, v);
};
