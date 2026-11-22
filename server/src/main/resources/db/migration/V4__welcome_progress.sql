ALTER TABLE planning_space ADD COLUMN welcome_step TEXT
  CHECK (welcome_step IN ('OVERVIEW', 'BUSINESS_DAY', 'SCHEDULE', 'AI', 'FINISH'));
ALTER TABLE planning_space ADD COLUMN welcome_ai_skipped INTEGER
  CHECK (welcome_ai_skipped IN (0, 1));
ALTER TABLE planning_space ADD COLUMN welcome_completed_at INTEGER;
