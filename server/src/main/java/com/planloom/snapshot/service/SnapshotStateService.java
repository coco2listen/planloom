package com.planloom.snapshot.service;

import java.time.Instant;

public interface SnapshotStateService {
    void initializeDefaults(Instant now);
}
