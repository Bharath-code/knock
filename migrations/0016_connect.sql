-- A Yes connects people. NULL = this sender never agreed to share their email (every knock sent before this).
ALTER TABLE knocks ADD COLUMN share_email_at INTEGER;
-- Off until the owner turns it on: their email then goes to senders they say Yes to.
ALTER TABLE notification_prefs ADD COLUMN share_email INTEGER NOT NULL DEFAULT 0;
