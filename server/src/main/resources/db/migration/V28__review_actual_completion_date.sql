-- 保留旧达标日期和载体复合外键；跨日执行时另存实际完成日期。
ALTER TABLE review_pass ADD COLUMN actual_completion_business_date
  TEXT REFERENCES business_day (business_date) ON DELETE RESTRICT;

CREATE INDEX ix_review_pass_operation ON review_pass (operation_id);
