package com.planloom.task.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.DependencyGraph;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.GraphViolation.Kind;
import com.planloom.common.exception.GraphViolation.Relation;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.ProblemCode;
import com.planloom.task.mapper.TaskGraphMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskDependency;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 任务结构在调用方的写事务中按完整变更后图校验并写入。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class TaskGraphService {
    private final TaskGraphMapper graph;
    private final TaskMapper tasks;

    /**
     * 一次应用父任务变更与依赖变更。调用方先校验引用，并为新任务写入节点。
     *
     * @param parents 每个变更任务的新父节点，可清空
     * @param dependencies 将要写入的依赖
     * @param replacedSources 要整体替换依赖的任务
     * @throws BusinessException 拟议父子图或依赖图不满足约束
     */
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void apply(List<ParentChange> parents, List<TaskDependency> dependencies, Set<Long> replacedSources) {
        if (TransactionSynchronizationManager.isCurrentTransactionReadOnly()) {
            throw new IllegalStateException("任务图变更需要写事务");
        }
        if (parents.isEmpty() && dependencies.isEmpty() && replacedSources.isEmpty()) {
            return;
        }
        Map<Long, List<Long>> hierarchy = new LinkedHashMap<>();
        graph.parents().forEach(row -> assignParent(hierarchy, new ParentChange(row.taskId(), row.parentId())));
        parents.forEach(change -> assignParent(hierarchy, change));
        DependencyGraph<Long> parentGraph = new DependencyGraph<>(hierarchy);
        validateCycle(parentGraph, Relation.TASK_PARENT);

        Map<Long, List<Long>> outgoing = new LinkedHashMap<>();
        graph.dependencies().stream().filter(edge -> !replacedSources.contains(edge.taskId()))
            .forEach(edge -> addDependency(outgoing, edge));
        dependencies.forEach(edge -> addDependency(outgoing, edge));
        validateCycle(new DependencyGraph<>(outgoing), Relation.TASK_DEPENDENCY);
        outgoing.forEach((taskId, predecessors) -> predecessors.forEach(predecessor -> {
            parentGraph.path(taskId, predecessor).ifPresent(path -> {
                throw invalid(Relation.TASK_DEPENDENCY, Kind.ANCESTOR, path);
            });
            parentGraph.path(predecessor, taskId).ifPresent(path -> {
                throw invalid(Relation.TASK_DEPENDENCY, Kind.DESCENDANT, path);
            });
        }));

        parents.forEach(change -> tasks.update(Wrappers.<Task>update()
            .eq("id", change.taskId()).set("parent_id", change.parentId())));
        replacedSources.forEach(graph::deleteDependencies);
        dependencies.forEach(graph::insertDependency);
    }

    private static void assignParent(Map<Long, List<Long>> hierarchy, ParentChange change) {
        hierarchy.put(change.taskId(), change.parentId() == null ? List.of() : List.of(change.parentId()));
    }

    private static void addDependency(Map<Long, List<Long>> outgoing, TaskDependency edge) {
        outgoing.computeIfAbsent(edge.taskId(), key -> new ArrayList<>()).add(edge.dependsOnTaskId());
    }

    private static void validateCycle(DependencyGraph<Long> graph, Relation relation) {
        graph.cycle().ifPresent(path -> {
            throw invalid(relation, Kind.CYCLE, path);
        });
    }

    private static BusinessException invalid(Relation relation, Kind kind, List<Long> path) {
        GraphViolation violation = new GraphViolation(relation, kind,
            path.stream().map(String::valueOf).toList());
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
            "任务父子或依赖关系不合法", problem -> problem.setGraphViolation(violation));
    }

    public record ParentChange(long taskId, Long parentId) {
    }
}
