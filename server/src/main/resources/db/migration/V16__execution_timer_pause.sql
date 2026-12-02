ALTER TABLE execution_segment ADD COLUMN timer_paused INTEGER CHECK (timer_paused IN (0, 1));
