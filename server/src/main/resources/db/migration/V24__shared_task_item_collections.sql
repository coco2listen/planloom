CREATE TABLE item_collection (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    created_at INTEGER NOT NULL
);

CREATE TABLE collection_item (
    id INTEGER PRIMARY KEY,
    collection_id INTEGER NOT NULL REFERENCES item_collection(id) ON DELETE RESTRICT,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    content TEXT CHECK (length(content) <= 4000),
    version INTEGER NOT NULL DEFAULT 0 CHECK (version >= 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (collection_id, id)
);

CREATE TABLE task_item_collection (
    id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES task(id) ON DELETE RESTRICT,
    collection_id INTEGER NOT NULL REFERENCES item_collection(id) ON DELETE RESTRICT,
    UNIQUE (task_id, collection_id)
);
CREATE INDEX idx_task_item_collection_collection ON task_item_collection(collection_id);

CREATE TABLE item_processing_record (
    id INTEGER PRIMARY KEY,
    collection_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    task_id INTEGER NOT NULL,
    task_name TEXT NOT NULL,
    business_date TEXT NOT NULL CHECK (date(business_date) IS business_date),
    result TEXT CHECK (length(result) <= 4000),
    recorded_at INTEGER NOT NULL,
    FOREIGN KEY (collection_id, item_id) REFERENCES collection_item(collection_id, id) ON DELETE RESTRICT,
    FOREIGN KEY (task_id, collection_id) REFERENCES task_item_collection(task_id, collection_id) ON DELETE RESTRICT
);
CREATE INDEX idx_item_processing_record_item ON item_processing_record(item_id, recorded_at DESC, id DESC);
CREATE INDEX idx_item_processing_record_task ON item_processing_record(task_id, collection_id);
