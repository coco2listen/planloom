package com.planloom.goal.service;

import com.planloom.common.DependencyGraph;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.mapper.GoalAttributionMapper;
import com.planloom.goal.mapper.GoalAttributionMapper.PhaseMembership;
import com.planloom.task.mapper.TaskGraphMapper;
import com.planloom.task.mapper.TaskGraphMapper.TaskGraphRow;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CrossLayerDependencyValidator {
    private final GoalAttributionMapper goals;
    private final TaskGraphMapper taskGraph;

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void validate() {
        Map<Vertex, List<Vertex>> outgoing = new LinkedHashMap<>();
        for (PhaseMembership phase : goals.phaseMemberships()) {
            add(outgoing, VertexType.GOAL_ENTRY.at(phase.goalId()), VertexType.PHASE_ENTRY.at(phase.phaseId()));
            add(outgoing, VertexType.PHASE_EXIT.at(phase.phaseId()), VertexType.GOAL_EXIT.at(phase.goalId()));
        }
        for (TaskGraphRow task : taskGraph.taskRows()) {
            if (task.phaseId() == null) {
                continue;
            }
            Vertex vertex = VertexType.TASK.at(task.taskId());
            add(outgoing, VertexType.PHASE_ENTRY.at(task.phaseId()), vertex);
            add(outgoing, vertex, VertexType.PHASE_EXIT.at(task.phaseId()));
        }
        goals.goalPrecedences().forEach(edge -> addPrecedence(outgoing,
            VertexType.GOAL_ENTRY, VertexType.GOAL_EXIT, edge.predecessorGoalId(), edge.successorGoalId()));
        goals.allPhasePrecedences().forEach(edge -> addPrecedence(outgoing,
            VertexType.PHASE_ENTRY, VertexType.PHASE_EXIT, edge.predecessorPhaseId(), edge.successorPhaseId()));
        taskGraph.dependencies().forEach(
            edge -> add(outgoing, VertexType.TASK.at(edge.dependsOnTaskId()), VertexType.TASK.at(edge.taskId())));

        new DependencyGraph<>(outgoing).cycle().ifPresent(path -> {
            GraphViolation violation = new GraphViolation(GraphViolation.Relation.CROSS_LAYER_DEPENDENCY,
                GraphViolation.Kind.CYCLE, path.stream().map(Vertex::pathToken).toList());
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
                "目标、阶段与任务的依赖关系存在跨层环", problem -> problem.setGraphViolation(violation));
        });
    }

    private static void addPrecedence(Map<Vertex, List<Vertex>> outgoing, VertexType entry, VertexType exit,
        long predecessor, long successor) {
        add(outgoing, entry.at(predecessor), exit.at(predecessor));
        add(outgoing, entry.at(successor), exit.at(successor));
        add(outgoing, exit.at(predecessor), entry.at(successor));
    }

    private static void add(Map<Vertex, List<Vertex>> outgoing, Vertex from, Vertex to) {
        outgoing.computeIfAbsent(from, vertex -> new ArrayList<>()).add(to);
    }

    private enum VertexType {
        GOAL_ENTRY,
        GOAL_EXIT,
        PHASE_ENTRY,
        PHASE_EXIT,
        TASK;

        Vertex at(long id) {
            return new Vertex(this, id);
        }
    }

    private record Vertex(VertexType type, long id) {
        String pathToken() {
            return type.name() + ":" + id;
        }
    }
}
