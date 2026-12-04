-- 保留业务日期设置的修订水位，供已打开的编辑器继续判断版本冲突。
CREATE TABLE day_boundary_revision (
  id       INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL CHECK (revision >= 0)
);

INSERT INTO day_boundary_revision (id, revision)
SELECT 1, COALESCE(MAX(revision), 0) FROM day_boundary_write;

DROP TABLE day_boundary_write;
DROP TABLE idempotency_record;
