package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.DeletionBlockerVO.Kind;
import com.planloom.common.exception.ProblemCode;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.service.RouteDeletionService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RouteDeletionServiceImpl implements RouteDeletionService {
    private static final String ID = "id";

    private final PhaseMapper phases;
    private final DecisionService decisions;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deletePhase(long id) {
        if (!phases.exists(Wrappers.<Phase>query().eq(ID, id))) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到阶段");
        }
        long taskCount = phases.assignedTaskCount(id);
        if (taskCount > 0) {
            DeletionBlockerVO blocker = new DeletionBlockerVO(Kind.TASK_ATTRIBUTIONS, taskCount, null,
                List.of(), List.of());
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "阶段仍有所属任务",
                problem -> problem.setDeletionBlockers(List.of(blocker)));
        }
        decisions.unlinkDeletedTarget(LinkTargetType.PHASE, id);
        phases.deleteById(id);
    }
}
