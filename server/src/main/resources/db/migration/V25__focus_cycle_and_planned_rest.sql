ALTER TABLE schedule_setting
  ADD COLUMN require_on_time_rest INTEGER NOT NULL DEFAULT 0 CHECK (require_on_time_rest IN (0, 1));

ALTER TABLE plan_version_item
  ADD COLUMN work_intent TEXT CHECK (work_intent IS NULL OR (work_intent IN ('OUTCOME', 'PARTICIPATION') AND kind <> 'LIFE'));
ALTER TABLE plan_version_item
  ADD COLUMN rest_delay_minutes INTEGER CHECK (rest_delay_minutes IS NULL OR (rest_delay_minutes > 0 AND kind <> 'LIFE'));
ALTER TABLE plan_version_item
  ADD COLUMN delayed_rest_minutes INTEGER CHECK (
    (rest_delay_minutes IS NULL AND delayed_rest_minutes IS NULL) OR
    (rest_delay_minutes IS NOT NULL AND delayed_rest_minutes IS NOT NULL AND delayed_rest_minutes > 0)
  );
