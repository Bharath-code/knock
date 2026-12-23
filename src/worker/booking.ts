import { PROFILE_SLUG } from "../shared/door";
import { bookingUrl, joinUrl, type LinkKind } from "../shared/booking";
import { PLACEHOLDER } from "./auth";
import type { OwnerUser } from "./inbox";

// kind, replyTo and shared are optional so jobs queued before they existed still send.
export type YesJob = { type: "yes"; to: string; note: string | null; url: string | null; kind?: LinkKind; replyTo?: string | null; shared?: boolean; knockId: string; at: number };

// ponytail: one link per owner, stored on the profile door; per-door overrides when someone asks
export const setBooking = async (db: D1Database, o: OwnerUser, url: string | null) =>
  (
    await db
      .prepare("UPDATE doors SET yes_action_json = ?1 WHERE owner_user_id = ?2 AND slug = ?3")
      .bind(url && JSON.stringify({ type: "booking", url }), o.userId, PROFILE_SLUG)
      .run()
  ).meta.changes === 1;

export type YesLink = { kind: LinkKind; url: string };

export const readLink = (json: string | null): YesLink | null => {
  try {
    const a = JSON.parse(json ?? "null") as { type?: string; url?: unknown } | null;
    const url = a?.type === "booking" ? bookingUrl(a.url) : a?.type === "join" ? joinUrl(a.url) : null;
    return url ? { kind: a!.type as LinkKind, url } : null;
  } catch {
    return null;
  }
};

// A door's own join link wins over the owner's booking link. The profile door holds the booking link.
export const setJoin = async (db: D1Database, o: OwnerUser, doorId: string, url: string | null) =>
  (
    await db
      .prepare("UPDATE doors SET yes_action_json = ?1 WHERE id = ?2 AND owner_user_id = ?3 AND slug != ?4")
      .bind(url && JSON.stringify({ type: "join", url }), doorId, o.userId, PROFILE_SLUG)
      .run()
  ).meta.changes === 1;

export const getBooking = async (db: D1Database, o: OwnerUser) =>
  readLink(
    (await db.prepare("SELECT yes_action_json AS a FROM doors WHERE owner_user_id = ?1 AND slug = ?2").bind(o.userId, PROFILE_SLUG).first<{ a: string | null }>())?.a ?? null,
  )?.url ?? null;

// The one place that decides what a Yes on this knock hands over, for both the email and the status page.
export const yesDetails = async (db: D1Database, knockId: string) => {
  const r = await db
    .prepare(
      `SELECT d.yes_action_json AS own, pd.yes_action_json AS fallback, k.share_email_at AS consent, op.email AS email, np.share_email AS share
       FROM knocks k JOIN doors d ON d.id = k.door_id JOIN users u ON u.id = d.owner_user_id JOIN people op ON op.id = u.person_id
       LEFT JOIN notification_prefs np ON np.person_id = op.id
       LEFT JOIN doors pd ON pd.owner_user_id = d.owner_user_id AND pd.slug = '${PROFILE_SLUG}'
       WHERE k.id = ?1`,
    )
    .bind(knockId)
    .first<{ own: string | null; fallback: string | null; consent: number | null; email: string; share: number | null }>();
  const link = readLink(r?.own ?? null) ?? readLink(r?.fallback ?? null);
  return {
    url: link?.url ?? null,
    kind: link?.kind,
    replyTo: r?.share === 1 && !r.email.endsWith(PLACEHOLDER) ? r.email : null,
    shared: r?.consent != null,
  };
};

export const yesJob = async (db: D1Database, o: OwnerUser, knockId: string, at: number): Promise<YesJob | null> => {
  const r = await db
    .prepare(
      `SELECT p.email AS "to", dec.note AS note
       FROM decisions dec JOIN knocks k ON k.id = dec.knock_id JOIN people p ON p.id = k.person_id
       WHERE dec.knock_id = ?1 AND dec.actor_user_id = ?2 AND dec.answer = 'yes' AND dec.at = ?3`,
    )
    .bind(knockId, o.userId, at)
    .first<{ to: string; note: string | null }>();
  return r ? { type: "yes", to: r.to, note: r.note, ...(await yesDetails(db, knockId)), knockId, at } : null;
};

// Undo deletes the decision row, so a Yes that was taken back is skipped here.
export const stillYes = async (db: D1Database, knockId: string, at: number) =>
  (await db.prepare("SELECT 1 AS ok FROM decisions WHERE knock_id = ?1 AND answer = 'yes' AND at = ?2").bind(knockId, at).first()) !== null;
