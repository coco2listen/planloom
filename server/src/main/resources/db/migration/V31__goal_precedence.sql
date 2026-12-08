CREATE TABLE goal_precedence (
    predecessor_goal_id INTEGER NOT NULL REFERENCES goal(id) ON DELETE CASCADE,
    successor_goal_id INTEGER NOT NULL REFERENCES goal(id) ON DELETE CASCADE,
    PRIMARY KEY (predecessor_goal_id, successor_goal_id),
    CHECK (predecessor_goal_id <> successor_goal_id)
);

CREATE INDEX idx_goal_precedence_successor ON goal_precedence (successor_goal_id);
