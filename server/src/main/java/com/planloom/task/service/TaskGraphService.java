package com.planloom.task.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.ProblemCode;
import com.planloom.task.mapper.TaskGraphMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskDependency;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.ObjectMapper;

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
    private final ObjectMapper json;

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
        TaskGraphMapper.ViolationRow found = graph.findViolation(json.writeValueAsString(parents),
            json.writeValueAsString(dependencies), json.writeValueAsString(replacedSources));
        if (found != null) {
            GraphViolation violation =
                new GraphViolation(found.relation(), found.kind(), List.of(found.path().split(",")));
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
                "任务父子或依赖关系不合法", problem -> problem.setGraphViolation(violation));
        }
        parents.forEach(change -> tasks.update(Wrappers.<Task>update()
            .eq("id", change.taskId()).set("parent_id", change.parentId())));
        replacedSources.forEach(graph::deleteDependencies);
        dependencies.forEach(graph::insertDependency);
    }

    /**
     * 一个父任务节点覆盖。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ParentChange(long taskId, Long parentId) {
    }
}
