-- 成功结果独立于配置行，以便待生效配置被替换或取消后仍可重放。
CREATE TABLE day_boundary_write (
  operation_id        INTEGER PRIMARY KEY REFERENCES operation_record (id) ON DELETE RESTRICT,
  revision            INTEGER NOT NULL CHECK (revision >= 0),
  outcome             TEXT    NOT NULL CHECK (outcome IN ('IMMEDIATE', 'SCHEDULED', 'CANCELLED')),
  effective_from_date TEXT    NOT NULL CHECK (date(effective_from_date) IS effective_from_date)
);

CREATE INDEX ix_day_boundary_write_revision ON day_boundary_write (revision);
