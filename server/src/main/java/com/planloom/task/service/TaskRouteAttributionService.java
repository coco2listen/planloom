package com.planloom.task.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.task.mapper.TaskGoalLinkMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.dto.TaskAttributionDTO;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskGoalLink;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 由 task 模块应用路线移动涉及的当前归属及修订。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class TaskRouteAttributionService {
    private final TaskGoalLinkMapper links;
    private final TaskMapper tasks;
    private final AuditService audit;

    /**
     * @param milestoneId 里程碑标识
     * @param destination 新所属阶段
     * @return 将更新的当前归属及其版本
     */
    public List<PhaseAlignment> previewMilestoneMove(long milestoneId, Long destination) {
        if (destination == null) {
            return List.of();
        }
        return links.selectList(Wrappers.<TaskGoalLink>query()
            .eq("milestone_id", milestoneId)
            .orderByAsc("id")).stream()
            .filter(
                link -> link.phaseId() != null && !Objects.equals(link.phaseId(), destination))
            .map(link -> new PhaseAlignment(link.id(), link.taskId(), link.phaseId(), destination, link.version(),
                tasks.selectById(link.taskId()).version()))
            .toList();
    }

    /**
     * 改写当前规划中的阶段引用。目标归属未变化，过去投入与有效目标区间无需改写。
     *
     * @param alignments 同事务内计算出的归属明细
     * @param operation 路线确认操作
     * @param time 路线确认时刻
     */
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void applyMilestoneMove(List<PhaseAlignment> alignments, long operation, long time) {
        for (PhaseAlignment alignment : alignments) {
            long taskId = alignment.taskId();
            List<TaskAttributionDTO> before = attributions(taskId);
            links.update(Wrappers.<TaskGoalLink>update()
                .eq("id", alignment.linkId())
                .set("phase_id", alignment.toPhaseId())
                .set("version", alignment.linkVersion() + 1)
                .set("updated_at", time));
            long version = tasks.selectById(taskId).version() + 1;
            tasks.update(Wrappers.<Task>update()
                .eq("id", taskId)
                .set("version", version)
                .set("updated_at", time));
            audit.revision(operation, "TASK", taskId, version, "attributions", before, attributions(taskId));
        }
    }

    /**
     * @param id 阶段标识
     * @return 按任务标识排序的当前阶段归属
     */
    public List<PreviewRefVO> referencesForPhase(long id) {
        return taskReferences("phase_id", id);
    }

    /**
     * @param id 里程碑标识
     * @return 按任务标识排序的当前里程碑归属
     */
    public List<PreviewRefVO> referencesForMilestone(long id) {
        return taskReferences("milestone_id", id);
    }

    private List<PreviewRefVO> taskReferences(String column, long id) {
        List<Long> ids = links.selectList(Wrappers.<TaskGoalLink>query()
            .eq(column, id).orderByAsc("task_id"))
            .stream().map(TaskGoalLink::taskId).toList();
        return ids.isEmpty() ? List.of() : tasks.selectByIds(ids).stream()
            .sorted(Comparator.comparingLong(Task::id))
            .map(task -> new PreviewRefVO(RefTargetType.TASK, Long.toString(task.id()), task.name(), false)).toList();
    }

    private List<TaskAttributionDTO> attributions(long taskId) {
        return links.selectList(Wrappers.<TaskGoalLink>query()
            .eq("task_id", taskId)
            .orderByAsc("goal_id")).stream()
            .map(link -> new TaskAttributionDTO(Long.toString(link.goalId()), id(link.phaseId()),
                id(link.milestoneId())))
            .toList();
    }

    private static String id(Long value) {
        return value == null ? null : value.toString();
    }

    /**
     * 在里程碑移动时需要调整的当前任务归属。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record PhaseAlignment(long linkId, long taskId, Long fromPhaseId, Long toPhaseId, long linkVersion,
        long taskVersion) {
    }

}
