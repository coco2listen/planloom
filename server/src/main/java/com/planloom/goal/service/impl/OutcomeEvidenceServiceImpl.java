package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.MilestoneMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.mapper.GoalMapper.ConditionRow;
import com.planloom.goal.mapper.GoalMapper.EvidenceTaskRow;
import com.planloom.goal.mapper.OutcomeEvidenceMapper;
import com.planloom.goal.model.dto.RecordEvidenceDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeEvidence;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.OutcomeConditionVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalLifecycleCore;
import com.planloom.goal.service.GoalService;
import com.planloom.goal.service.OutcomeEvidenceReadService;
import com.planloom.goal.service.OutcomeEvidenceReadService.Check;
import com.planloom.goal.service.OutcomeEvidenceService;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.enums.TaskStatus;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class OutcomeEvidenceServiceImpl implements OutcomeEvidenceService {

    private final GoalMapper mapper;
    private final MilestoneMapper milestoneRows;
    private final PhaseMapper phaseRows;
    private final OutcomeEvidenceMapper evidence;
    private final TaskMapper tasks;
    private final OutcomeEvidenceReadService reads;
    private final GoalChangeSupport support;
    private final GoalLifecycleCore lifecycle;
    private final GoalService goals;
    private final Clock clock;
    private final IdentifierGenerator identifiers;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public OutcomeConditionVO record(long conditionId, RecordEvidenceDTO input) {
        ConditionRow condition = writableCondition(conditionId);
        if (condition.retiredAt() != null || condition.referencedMilestoneId() != null) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, "此成果条件不能记录证明");
        }
        Long taskId = input.taskId() == null ? null : completedTask(input.taskId());
        Instant now = clock.instant();
        long time = now.toEpochMilli();
        if (condition.evidenceId() != null) {
            withdrawCurrent(condition.evidenceId(), time);
        }
        long id = identifiers.nextId(input).longValue();
        evidence.insert(new OutcomeEvidence(id, conditionId, input.content(), input.linkUrl(), input.localPath(),
            taskId, null, 0, time, time));
        return finishCondition(condition, now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public OutcomeConditionVO withdraw(long conditionId) {
        ConditionRow condition = writableCondition(conditionId);
        if (condition.retiredAt() != null || condition.evidenceId() == null) {
            throw GoalChangeSupport.invalidTransition("没有可撤回的成果证明");
        }
        Instant now = clock.instant();
        withdrawCurrent(condition.evidenceId(), now.toEpochMilli());
        return finishCondition(condition, now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public MilestoneVO achievement(long milestoneId, boolean undo) {
        Milestone milestone = support.requireMilestone(milestoneId);
        support.requireGoal(milestone.goalId());
        Milestone.Status target = achievementTarget(milestone, undo);
        List<Check> checks = undo ? List.of() : reads.forMilestones(List.of(milestoneId));
        List<PreviewRefVO> missing = OutcomeEvidenceReadService.missing(checks);
        if (!missing.isEmpty()) {
            throw OutcomeEvidenceReadService.incomplete(missing);
        }
        Instant now = clock.instant();
        lifecycle.setMilestoneStatus(milestone, target, now);
        return milestoneView(milestone);
    }

    private static Milestone.Status achievementTarget(Milestone milestone, boolean undo) {
        if (undo && milestone.status() == Milestone.Status.ACHIEVED) {
            return Milestone.Status.NOT_ACHIEVED;
        }
        boolean open =
            milestone.status() == Milestone.Status.NOT_ACHIEVED || milestone.status() == Milestone.Status.PAUSED;
        if (!undo && open) {
            return Milestone.Status.ACHIEVED;
        }
        throw GoalChangeSupport.invalidTransition("里程碑状态不允许执行此操作");
    }

    private MilestoneVO milestoneView(Milestone milestone) {
        return goals.milestone(milestone.goalId(), milestone.id());
    }

    private ConditionRow writableCondition(long id) {
        ConditionRow condition = requireCondition(id);
        support.requireGoal(ownerGoalId(condition));
        return condition;
    }

    private ConditionRow requireCondition(long id) {
        ConditionRow condition = mapper.outcomeCondition(id);
        if (condition != null) {
            return condition;
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到成果条件");
    }

    private long ownerGoalId(ConditionRow condition) {
        return condition.phaseId() == null ? support.existingMilestone(condition.milestoneId()).goalId()
            : phaseRows.selectById(condition.phaseId()).goalId();
    }

    private long completedTask(String value) {
        long id = GoalChangeSupport.id(value);
        Task task = tasks.selectActiveById(id);
        if (task != null && task.status() == TaskStatus.COMPLETED) {
            return id;
        }
        if (task == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到证明引用的任务");
        }
        throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.EVIDENCE_TASK_NOT_COMPLETED,
            "证明只可引用已完成的任务");
    }

    private void withdrawCurrent(long id, long time) {
        evidence.update(Wrappers.<OutcomeEvidence>update().eq("id", id).isNull("withdrawn_at")
            .set("withdrawn_at", time).set("updated_at", time).setIncrBy("version", 1));
    }

    private OutcomeConditionVO finishCondition(ConditionRow condition, Instant now) {
        long version = condition.version() + 1;
        long id = condition.id();
        mapper.updateConditionEvidenceVersion(id, version, now.toEpochMilli());
        return conditionView(id);
    }

    private OutcomeConditionVO conditionView(long id) {
        ConditionRow condition = requireCondition(id);
        Milestone reference = condition.referencedMilestoneId() == null ? null
            : milestoneRows.selectById(condition.referencedMilestoneId());
        EvidenceTaskRow task = condition.taskId() == null ? null
            : mapper.evidenceTasks(List.of(condition.taskId())).stream().findFirst().orElse(null);
        boolean cancelled = support.existingGoal(ownerGoalId(condition)).status() == Goal.Status.CANCELLED;
        return GoalReadConverter.condition(OutcomeEvidenceReadService.check(condition, task, reference),
            reference, task, cancelled);
    }
}
