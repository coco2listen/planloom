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

/** 阶段关系在调用方的写事务中按完整变更后图校验。 */
@Service
@RequiredArgsConstructor
public class PhaseGraphService {
    private final GoalMapper mapper;

    @Transactional(propagation = Propagation.MANDATORY)
    public void addPrecedences(long goalId, List<PhasePrecedence> added) {
        if (added.isEmpty())
            return;
        String cycle = mapper.findPrecedenceCycle(goalId, added);
        if (cycle != null) {
            var violation = new GraphViolation(GraphViolation.Relation.PHASE_PRECEDENCE,
                GraphViolation.Kind.CYCLE, List.of(cycle.split(",")));
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
                "阶段先后关系存在环", problem -> problem.setGraphViolation(violation));
        }
        added.forEach(mapper::insertPrecedence);
    }
}
