-- The second copy of accepted Preserves (backup.mjs; code review 2027-01-02). Which accepted version of each Preserve
-- is in the backup bucket, and which deleted Preserves have had their backup removed (30 days after the delete).
-- The runner's upkeep reads and writes these; nobody else does. Safe to run again.
alter table copy add column if not exists backed_up_version int;
alter table copy add column if not exists backed_up_at timestamptz;
alter table copy_tombstone add column if not exists backup_cleared_at timestamptz;
