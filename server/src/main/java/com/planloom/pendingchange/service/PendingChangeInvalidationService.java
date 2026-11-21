package com.planloom.pendingchange.service;

import com.planloom.pendingchange.mapper.PendingChangeMapper;
import com.planloom.pendingchange.model.entity.PendingChange;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在业务写事务内处理取消影响，和提议审核执行器独立。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class PendingChangeInvalidationService {
    private final PendingChangeMapper mapper;
    private final PendingChangeObservations observations;

    /**
     * @param goalId 所属目标标识
     * @param milestoneId 若有值则只检查该里程碑
     * @param excludedId 由确认操作处理的提议
     * @return 取消后失效的待确认提议
     */
    public List<PendingChange> affected(long goalId, Long milestoneId, Long excludedId) {
        return mapper.forGoal(goalId, observations.milestoneScope(goalId)).stream()
            .filter(row -> !Objects.equals(row.id(), excludedId))
            .filter(row -> milestoneId == null
                || row.targetType() == PendingChangeTargetType.MILESTONE && milestoneId.equals(row.targetId()))
            .toList();
    }

    /**
     * @param changes 同一事务内刚确认的取消影响
     * @param reason 失效原因
     * @param operation 取消操作的审计标识
     * @param now 取消时刻
     */
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void invalidate(List<PendingChange> changes, String reason, long operation, Instant now) {
        for (PendingChange change : changes) {
            int updated = mapper.resolve(change.id(), PendingChangeStatus.INVALIDATED, reason, change.targetId(),
                operation, now.toEpochMilli());
            if (updated != 1) {
                throw new IllegalStateException("待确认变更的状态在同一写事务中发生变化");
            }
        }
    }
}
