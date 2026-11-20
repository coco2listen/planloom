package com.planloom.snapshot.service;

import java.time.Instant;

public interface SnapshotStateService {
    public void initializeDefaults(Instant now);
}
