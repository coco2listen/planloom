package com.planloom.goal.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.PhasePrecedence;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 阶段关系在调用方的写事务中按完整变更后图校验。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class PhaseGraphService {
    private final GoalMapper mapper;

    /**
     * 校验完整变更后图并写入新增关系。
     *
     * @param goalId 目标标识
     * @param added 新增阶段关系
     * @throws BusinessException 阶段关系成环时
     */
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void addPrecedences(long goalId, List<PhasePrecedence> added) {
        updatePrecedences(goalId, added, List.of());
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void updatePrecedences(long goalId, List<PhasePrecedence> added, List<PhasePrecedence> removed) {
        if (added.isEmpty() && removed.isEmpty()) {
            return;
        }
        String cycle = mapper.findPrecedenceCycle(goalId, added, removed);
        if (cycle != null) {
            throw cycleError(cycle);
        }
        removed.forEach(mapper::deletePrecedence);
        added.forEach(mapper::insertPrecedence);
    }

    public static BusinessException cycleError(String cycle) {
        GraphViolation violation = new GraphViolation(GraphViolation.Relation.PHASE_PRECEDENCE,
            GraphViolation.Kind.CYCLE, List.of(cycle.split(",")));
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
            "阶段先后关系存在环", problem -> problem.setGraphViolation(violation));
    }
}
