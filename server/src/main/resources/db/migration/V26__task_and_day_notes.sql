CREATE TABLE task_note (
    task_id INTEGER NOT NULL REFERENCES task(id) ON DELETE RESTRICT,
    stage_name TEXT NOT NULL DEFAULT '' CHECK (length(stage_name) <= 200),
    kind TEXT NOT NULL CHECK (kind IN ('FACT', 'EXPERIENCE')),
    content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 4000),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (task_id, stage_name, kind)
);

CREATE TABLE day_note (
    business_date TEXT NOT NULL CHECK (date(business_date) IS business_date),
    kind TEXT NOT NULL CHECK (kind IN ('FACT', 'DATE_REQUIREMENT', 'EXPERIENCE')),
    content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 4000),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (business_date, kind)
);
