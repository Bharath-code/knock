import { REVEAL_MS } from "../shared/booking";
import { stripLinks } from "../shared/links";
import { answerRate, titleLine } from "../shared/door";
import type { HistoryRow, MyDoor } from "../shared/inbox";
import type { OwnerUser } from "./inbox";
import { BADGE_MIN_RATE } from "./stats";

type DoorRow = {
  id: string; slug: string; kind: string; handle: string; post: string | null; status: string; days: number; optin: number; listed: number;
  rate: number | null; hours: number | null; total: number; answered: number; waiting: number;
};

export const listDoors = async (db: D1Database, o: OwnerUser, now = Date.now()): Promise<MyDoor[]> => {
  const { results } = await db
    .prepare(
      `SELECT d.id, d.slug, d.kind, p.handle, d.post_text AS post, d.status, d.window_days AS days, d.badge_optin AS optin, d.listed_optin AS listed,
              s.answer_rate_90d AS rate, s.median_answer_hours AS hours, COALESCE(s.knocks_total, 0) AS total, COALESCE(s.answered_in_window, 0) AS answered,
              (SELECT COUNT(*) FROM knocks k WHERE k.door_id = d.id AND k.status IN ('new', 'seen') AND k.expires_at > ?2) AS waiting
       FROM doors d JOIN users u ON u.id = d.owner_user_id JOIN people p ON p.id = u.person_id LEFT JOIN door_stats s ON s.door_id = d.id
       WHERE d.owner_user_id = ?1 ORDER BY d.status <> 'open', d.kind <> 'profile', d.created_at DESC`,
    )
    .bind(o.userId, now)
    .all<DoorRow>();
  return results.map((r) => {
    const profile = r.kind === "profile";
    return {
      doorId: r.id, slug: r.slug, name: profile ? "Your profile door" : titleLine(r.post ?? "") || r.slug,
      path: `/d/${r.handle}${profile ? "" : `/${r.slug}`}`, profile, open: r.status === "open", days: r.days,
      total: r.total, waiting: r.waiting, rate: answerRate(r.total, r.answered), hours: r.hours,
      optin: r.optin === 1, listed: r.listed === 1, pct: r.rate === null ? null : Math.round(r.rate * 100),
      shown: r.status === "open" && r.optin === 1 && r.rate !== null && r.rate >= BADGE_MIN_RATE,
    };
  });
};

// Closing stops new knocks only. Knocks already waiting keep their promise and stay in the inbox.
export const setDoorOpen = async (db: D1Database, o: OwnerUser, doorId: string, open: boolean, now = Date.now()) =>
  ((await db
    .prepare("UPDATE doors SET closed_at = CASE WHEN ?3 = 'open' THEN NULL WHEN status = 'open' THEN ?4 ELSE closed_at END, status = ?3 WHERE id = ?1 AND owner_user_id = ?2")
    .bind(doorId, o.userId, open ? "open" : "closed", now)
    .run()).meta.changes ?? 0) === 1;

export const HISTORY_MAX = 200;

// ponytail: newest 200, no paging; knocks are purged after 90 days, so add a cursor when an owner outgrows it
export const listHistory = async (db: D1Database, o: OwnerUser, now = Date.now()): Promise<HistoryRow[]> => {
  const { results } = await db
    .prepare(
      `SELECT k.id, d.slug, d.kind, k.answers_json, x.answer, x.note, x.at,
              CASE WHEN x.answer = 'yes' AND x.at <= ?2 AND k.share_email_at IS NOT NULL THEN p.email END AS email
       FROM knocks k JOIN doors d ON d.id = k.door_id JOIN people p ON p.id = k.person_id
       JOIN decisions x ON x.id = (SELECT id FROM decisions WHERE knock_id = k.id ORDER BY at DESC LIMIT 1)
       WHERE d.owner_user_id = ?1 AND k.status IN ('answered', 'expired')
       ORDER BY x.at DESC, k.id LIMIT ${HISTORY_MAX}`,
    )
    .bind(o.userId, now - REVEAL_MS)
    .all<{ id: string; slug: string; kind: string; answers_json: string; answer: HistoryRow["answer"]; note: string | null; at: number; email: string | null }>();
  return results.map((r) => {
    let message = "";
    try { message = (JSON.parse(r.answers_json) as { message?: string }).message ?? ""; } catch { /* unreadable answers: show the row without its text */ }
    return { id: r.id, door: r.kind === "profile" ? "Your door" : r.slug, message, answer: r.answer, note: r.note && stripLinks(r.note), at: r.at, ...(r.email ? { email: r.email } : {}) };
  });
};
