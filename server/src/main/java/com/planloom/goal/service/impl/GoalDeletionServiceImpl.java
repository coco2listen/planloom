package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.DeletionBlockerVO.Kind;
import com.planloom.common.exception.ProblemCode;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.decision.service.DecisionService.DeletedTarget;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.vo.GoalHeaderVO.BlockReason;
import com.planloom.goal.service.GoalDeletionService;
import com.planloom.rule.service.RuleCoreService;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GoalDeletionServiceImpl implements GoalDeletionService {
    private static final String ID = "id";

    private final GoalMapper goals;
    private final RuleCoreService rules;
    private final DecisionService decisions;
    private final Clock clock;

    @Override
    public List<BlockReason> restrictions(long id) {
        return goals.assignedTaskCount(id) == 0 ? List.of() : List.of(BlockReason.HAS_TASKS);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void delete(long id) {
        if (!goals.exists(Wrappers.<Goal>query().eq(ID, id))) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到目标");
        }
        long taskCount = goals.assignedTaskCount(id);
        if (taskCount > 0) {
            DeletionBlockerVO blocker = new DeletionBlockerVO(Kind.TASK_ATTRIBUTIONS, taskCount, null,
                List.of(), List.of());
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "目标的阶段仍有所属任务",
                problem -> problem.setDeletionBlockers(List.of(blocker)));
        }
        Set<DeletedTarget> targets = new HashSet<>();
        targets.add(new DeletedTarget(LinkTargetType.GOAL, id));
        goals.phaseIds(id).forEach(phaseId -> targets.add(new DeletedTarget(LinkTargetType.PHASE, phaseId)));
        rules.unlinkDeletedGoal(id, clock.instant());
        decisions.unlinkDeletedTargets(targets);
        goals.deleteById(id);
    }
}
