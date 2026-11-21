package com.planloom.pendingchange.service;

import com.planloom.audit.service.AuditService;
import com.planloom.pendingchange.mapper.PendingChangeMapper;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 由关联对象的永久删除事务清理以该对象为主目标的终态提议。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class PendingChangeDeletionService {
    private final PendingChangeMapper mapper;
    private final AuditService audit;

    public List<Long> references(String type, long id) {
        return mapper.referencing(type + ":" + id, type, id);
    }

    public List<String> referencedKeys(String keys) {
        return mapper.referencedKeys(keys);
    }

    public List<Long> terminal(String type, long id) {
        return mapper.terminalTarget(type, id);
    }

    public void removeTerminal(List<Long> ids, long operation, Instant now) {
        // 后续提议持有 supersedes 外键，先清理更新的提议。
        ids.forEach(id -> {
            mapper.deleteTerminal(id);
            audit.recordDeletion(operation, "PENDING_CHANGE", id, null, now);
        });
    }
}
