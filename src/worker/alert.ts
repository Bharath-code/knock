import { PLACEHOLDER } from "./auth";
import { ensurePrefs, excerpt, type DigestTop } from "./digest";

export type AlertJob = { type: "alert"; knockId: string };
// The knock is usually scored by then, and an owner with the inbox open has already seen it.
export const ALERT_DELAY_S = 60;
export const ALERT_GAP = 3_600_000;

export type Alert = { personId: string; prev: number | null; at: number; to: string; n: number; top: DigestTop[]; token: string };
export type AlertPlan = { do: "skip" } | { do: "wait"; seconds: number } | { do: "send"; alert: Alert };

const SKIP: AlertPlan = { do: "skip" };

// One email covers every knock still unseen when it goes out, so later jobs for those knocks find themselves covered.
export const planAlert = async (db: D1Database, knockId: string, now = Date.now()): Promise<AlertPlan> => {
  const k = await db
    .prepare(
      `SELECT k.created_at AS made, u.id AS userId, p.id AS personId, p.email AS "to", np.knock_alert_at AS prev
       FROM knocks k JOIN doors d ON d.id = k.door_id JOIN users u ON u.id = d.owner_user_id JOIN people p ON p.id = u.person_id
       LEFT JOIN notification_prefs np ON np.person_id = p.id
       WHERE k.id = ?1 AND k.status = 'new' AND k.spam = 0 AND k.expires_at > ?2 AND p.email NOT LIKE ?3 AND COALESCE(np.knock_alerts, 1) = 1`,
    )
    .bind(knockId, now, `%${PLACEHOLDER}`)
    .first<{ made: number; userId: string; personId: string; to: string; prev: number | null }>();
  if (!k || (k.prev !== null && k.made <= k.prev)) return SKIP;
  if (k.prev !== null && now - k.prev < ALERT_GAP) return { do: "wait", seconds: Math.ceil((k.prev + ALERT_GAP - now) / 1000) };
  await ensurePrefs(db, k.personId);
  const claimed = await db
    .prepare("UPDATE notification_prefs SET knock_alert_at = ?2 WHERE person_id = ?1 AND knock_alert_at IS ?3 RETURNING unsub_token AS token")
    .bind(k.personId, now, k.prev)
    .first<{ token: string }>();
  if (!claimed) return { do: "wait", seconds: ALERT_DELAY_S };
  const { results } = await db
    .prepare(
      `SELECT d.slug, d.kind, k.fit, k.answers_json, COUNT(*) OVER () AS n FROM knocks k JOIN doors d ON d.id = k.door_id
       WHERE d.owner_user_id = ?1 AND k.status = 'new' AND k.spam = 0 AND k.expires_at > ?2
       ORDER BY k.fit IS NULL, k.fit DESC, k.created_at ASC LIMIT 3`,
    )
    .bind(k.userId, now)
    .all<{ slug: string; kind: string; fit: number | null; answers_json: string; n: number }>();
  const top = results.map((r) => ({ door: r.kind === "profile" ? "Your door" : r.slug, fit: r.fit, excerpt: excerpt(r.answers_json) }));
  return { do: "send", alert: { personId: k.personId, prev: k.prev, at: now, to: k.to, n: results[0]?.n ?? 1, top, token: claimed.token } };
};

// The send failed: give the hour back, or the retry would think this knock was already covered.
export const releaseAlert = (db: D1Database, a: Alert) =>
  db.prepare("UPDATE notification_prefs SET knock_alert_at = ?2 WHERE person_id = ?1 AND knock_alert_at = ?3").bind(a.personId, a.prev, a.at).run();

export const alertsOff = async (db: D1Database, token: string) =>
  /^[0-9a-f]{32}$/.test(token) && ((await db.prepare("UPDATE notification_prefs SET knock_alerts = 0 WHERE unsub_token = ?1").bind(token).run()).meta.changes ?? 0) > 0;
