CREATE TABLE new_schedule_exception_slot (
  id                    INTEGER PRIMARY KEY,
  schedule_exception_id INTEGER NOT NULL,
  exception_version     INTEGER NOT NULL,
  start_local           TEXT CHECK (start_local GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]'),
  end_local             TEXT CHECK (end_local GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]'),
  start_offset_minutes  INTEGER,
  end_offset_minutes    INTEGER,
  activity_tag_id       INTEGER NOT NULL REFERENCES activity_tag (id) ON DELETE RESTRICT,
  fixed_occupied        INTEGER NOT NULL DEFAULT 0 CHECK (fixed_occupied IN (0, 1)),
  FOREIGN KEY (schedule_exception_id, exception_version)
    REFERENCES schedule_exception_revision (schedule_exception_id, exception_version) ON DELETE RESTRICT,
  CHECK (start_local IS NOT NULL OR start_offset_minutes IS NULL),
  CHECK (end_local IS NOT NULL OR end_offset_minutes IS NULL),
  CHECK (start_local IS NULL OR end_local IS NULL OR end_local > start_local
         OR start_offset_minutes IS NOT NULL OR end_offset_minutes IS NOT NULL)
);

INSERT INTO new_schedule_exception_slot (
  id, schedule_exception_id, exception_version, start_local, end_local, start_offset_minutes, end_offset_minutes,
  activity_tag_id, fixed_occupied
)
SELECT id, schedule_exception_id, exception_version, start_local, end_local, start_offset_minutes, end_offset_minutes,
       activity_tag_id, fixed_occupied
FROM schedule_exception_slot;

DROP TABLE schedule_exception_slot;
ALTER TABLE new_schedule_exception_slot RENAME TO schedule_exception_slot;

CREATE INDEX ix_schedule_exception_slot_revision ON schedule_exception_slot (schedule_exception_id, exception_version);
CREATE UNIQUE INDEX uq_schedule_exception_slot_start_anchor ON schedule_exception_slot (schedule_exception_id, exception_version) WHERE start_local IS NULL;
CREATE UNIQUE INDEX uq_schedule_exception_slot_end_anchor ON schedule_exception_slot (schedule_exception_id, exception_version) WHERE end_local IS NULL;
CREATE UNIQUE INDEX uq_schedule_exception_slot_start ON schedule_exception_slot (schedule_exception_id, exception_version, start_local, IFNULL(start_offset_minutes, -100000)) WHERE start_local IS NOT NULL;
CREATE INDEX ix_schedule_exception_slot_tag ON schedule_exception_slot (activity_tag_id);
