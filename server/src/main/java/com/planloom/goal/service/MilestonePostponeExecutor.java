package com.planloom.goal.service;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.vo.MilestonePostponePreviewVO;
import com.planloom.goal.model.vo.MilestonePostponePreviewVO.ProposalVO;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.service.PendingChangeExecutor;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.SortedMap;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 在审核时重算延期对同一里程碑及有关任务的实际影响。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class MilestonePostponeExecutor
    implements PendingChangeExecutor<MilestonePostponeExecutor.Postpone, ProposalVO> {
    private final GoalMapper mapper;
    private final GoalChangeSupport support;
    private final AuditService audit;

    @Override
    public PendingChangeType type() {
        return PendingChangeType.MILESTONE_POSTPONE;
    }

    @Override
    public Class<Postpone> payloadType() {
        return Postpone.class;
    }

    @Override
    public Class<ProposalVO> previewType() {
        return ProposalVO.class;
    }

    @Override
    public Prepared<ProposalVO> prepare(Long targetId, Postpone payload, Instant now) {
        Milestone milestone = support.requireMilestone(targetId);
        support.requireGoal(milestone.goalId());
        LocalDate date = payload.expectedDate();
        boolean notLater = date != null && milestone.expectedDate() != null && !date.isAfter(milestone.expectedDate());
        if (milestone.expectedDate() == null || notLater) {
            throw GoalChangeSupport.invalidTransition("该预计日期现已不属于里程碑延期");
        }
        SortedMap<String, Long> versions = new TreeMap<>();
        versions.put("MILESTONE:" + targetId, milestone.version());
        List<Long> linkedTasks = mapper.affectedRouteTasks(milestone.goalId(), List.of(), List.of(targetId));
        String basis = audit.previewBasis(type().name(),
            Arrays.asList(payload, versions, milestone.expectedDate(), linkedTasks));
        ProposalVO preview = new ProposalVO(new MilestonePostponePreviewVO(basis,
            GoalChangeSupport.ref(RefTargetType.MILESTONE, targetId, milestone.name()), milestone.expectedDate(),
            date, linkedTasks.size()));
        return new Prepared<>(preview, versions, null, null, operation -> {
            long version = milestone.version() + 1;
            mapper.updateMilestoneInfo(new Milestone(targetId, milestone.goalId(), milestone.phaseId(),
                milestone.name(), milestone.description(), date, milestone.status(), milestone.achievedAt(), version,
                milestone.createdAt(), now.toEpochMilli()));
            audit.revision(operation, "MILESTONE", targetId, version, "expectedDate", milestone.expectedDate(), date);
            return targetId;
        });
    }

    @Override
    public String invalidReason(ProposalVO original, ProposalVO current) {
        String name = current.milestonePostpone().milestone().name();
        return "里程碑「" + name + "」在 AI 提议后有修改，原确认内容不再成立，本次确认未更改预计时间。需要 AI 重新提议";
    }

    /**
     * 延期操作持久化的业务参数，空日期表示移除预计日期。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Postpone(@JsonSetter(nulls = Nulls.SET) LocalDate expectedDate) {
    }
}
