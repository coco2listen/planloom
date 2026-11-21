package com.planloom.snapshot.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.snapshot.mapper.SnapshotStateMapper;
import com.planloom.snapshot.model.entity.SnapshotState;
import com.planloom.snapshot.model.enums.SnapshotStaleCause;
import com.planloom.snapshot.service.SnapshotStateService;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 只在调用方的业务写事务中写入快照状态。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class SnapshotStateServiceImpl implements SnapshotStateService {
    static final long ROW_ID = 1L;

    private final SnapshotStateMapper settings;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void initializeDefaults(Instant now) {
        SnapshotState row = new SnapshotState();
        row.setId(ROW_ID);
        row.setUpdatedAt(now.toEpochMilli());
        settings.insert(row);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void markStale(SnapshotStaleCause cause, Instant now) {
        long millis = now.toEpochMilli();
        String column = switch (cause) {
            case PERMANENT_DELETION -> "stale_by_deletion";
            case NOTES_EXCLUDED -> "stale_by_notes_excluded";
        };
        settings.update(null, Wrappers.<SnapshotState>update().eq("id", ROW_ID)
            .set(column, true)
            .setSql("stale_since_at = min(coalesce(stale_since_at, {0}), {0})", millis)
            .setSql("invalidation_seq = invalidation_seq + 1")
            .set("updated_at", millis));
    }
}
