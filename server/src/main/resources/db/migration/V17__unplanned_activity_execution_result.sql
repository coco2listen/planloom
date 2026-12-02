ALTER TABLE unplanned_activity
    ADD COLUMN execution_result TEXT CHECK (execution_result IN ('COMPLETED', 'INCOMPLETE'));
