package com.planloom.pendingchange.service;

import com.planloom.audit.service.AuditService;
import com.planloom.pendingchange.mapper.PendingChangeMapper;
import java.time.Instant;
import java.util.List;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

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
    private final ObjectMapper json;

    public List<Long> references(String type, long id) {
        return mapper.referencing(type + ":" + id, type, id);
    }

    /**
     * @param goal 目标标识
     * @param phases 目标阶段标识
     * @param milestones 目标里程碑标识
     * @return 是否存在需要先处理的提议
     */
    public boolean referencesAny(long goal, List<Long> phases, List<Long> milestones) {
        List<String> keys = Stream.concat(Stream.of("GOAL:" + goal),
            Stream.concat(phases.stream().map(id -> "PHASE:" + id), milestones.stream().map(id -> "MILESTONE:" + id)))
            .toList();
        return !referencedKeys(json.writeValueAsString(keys)).isEmpty();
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
