-- 仅保留永久删除影响哪些业务日，删除内容与修订仍彻底清除。
CREATE TABLE execution_deletion_day (
  business_date TEXT    NOT NULL REFERENCES business_day (business_date) ON DELETE RESTRICT,
  operation_id  INTEGER NOT NULL REFERENCES operation_record (id) ON DELETE RESTRICT,
  PRIMARY KEY (business_date, operation_id)
) WITHOUT ROWID;
