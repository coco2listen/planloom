package com.planloom.snapshot.service.impl;

import com.planloom.snapshot.mapper.SnapshotStateMapper;
import com.planloom.snapshot.model.entity.SnapshotState;
import com.planloom.snapshot.service.SnapshotStateService;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在初始化事务中写入规划空间的快照状态初始记录。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class SnapshotStateServiceImpl implements SnapshotStateService {
    private final SnapshotStateMapper settings;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void initializeDefaults(Instant now) {
        SnapshotState row = new SnapshotState();
        row.setId(1L);
        row.setUpdatedAt(now.toEpochMilli());
        settings.insert(row);
    }
}
