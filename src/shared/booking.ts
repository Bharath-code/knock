const HOSTS = ["cal.com", "calendly.com"];

export const YES_DELAY_S = 10;

// Exact hosts only: these become buttons in email sent from our domain, so any-host would let a fake door phish.
const JOIN_HOSTS = ["testflight.apple.com", "play.google.com", "groups.google.com"];

// Nothing about a Yes is shown to either side until Undo has certainly closed.
export const REVEAL_MS = YES_DELAY_S * 1000;

const https = (s: unknown) => {
  if (typeof s !== "string" || s.length > 300) return null;
  try {
    const u = new URL(s.trim());
    return u.protocol === "https:" && !u.username && !u.password && !u.port ? u : null;
  } catch {
    return null;
  }
};

export const joinUrl = (s: unknown): string | null => {
  const u = https(s);
  return u && JOIN_HOSTS.includes(u.hostname) ? u.href : null;
};

export type LinkKind = "booking" | "join";

export const bookingUrl = (s: unknown): string | null => {
  if (typeof s !== "string" || s.length > 300) return null;
  try {
    const u = new URL(s.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) ? u.href : null;
  } catch {
    return null;
  }
};
