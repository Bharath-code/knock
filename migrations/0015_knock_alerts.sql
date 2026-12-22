-- New-knock email: its own switch and the time of the last one, so an owner gets at most one an hour.
ALTER TABLE notification_prefs ADD COLUMN knock_alerts INTEGER NOT NULL DEFAULT 1;
ALTER TABLE notification_prefs ADD COLUMN knock_alert_at INTEGER;
-- Anyone who already unsubscribed from email stays opted out.
UPDATE notification_prefs SET knock_alerts = 0 WHERE unsubscribed_at IS NOT NULL;
