package com.planloom.task.service;

import com.planloom.audit.service.AuditService;
import com.planloom.task.mapper.TaskRouteAttributionMapper;
import com.planloom.task.mapper.TaskRouteAttributionMapper.Link;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 由 task 模块应用路线移动涉及的当前归属及修订。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class TaskRouteAttributionService {
    private final TaskRouteAttributionMapper mapper;
    private final AuditService audit;

    /**
     * @param milestoneId 里程碑标识
     * @param destination 新所属阶段
     * @return 将更新的当前归属及其版本
     */
    public List<PhaseAlignment> previewMilestoneMove(long milestoneId, Long destination) {
        return mapper.milestoneLinks(milestoneId).stream()
            .filter(link -> !Objects.equals(link.phaseId(), destination))
            .map(link -> new PhaseAlignment(link.id(), link.taskId(), link.phaseId(), destination, link.version(),
                mapper.taskVersion(link.taskId())))
            .toList();
    }

    /**
     * 改写当前规划中的阶段引用。目标归属未变化，过去投入与有效目标区间无需改写。
     *
     * @param alignments 同事务内计算出的归属明细
     * @param operation 路线确认操作
     * @param time 路线确认时刻
     */
    public void applyMilestoneMove(List<PhaseAlignment> alignments, long operation, long time) {
        for (PhaseAlignment alignment : alignments) {
            long taskId = alignment.taskId();
            List<Attribution> before = attributions(taskId);
            mapper.updateLink(alignment.linkId(), alignment.toPhaseId(), time);
            long version = mapper.taskVersion(taskId) + 1;
            mapper.updateTaskVersion(taskId, version, time);
            audit.revision(operation, "TASK", taskId, version, "attributions", before, attributions(taskId));
        }
    }

    private List<Attribution> attributions(long taskId) {
        return mapper.taskLinks(taskId).stream().map(link -> new Attribution(Long.toString(link.goalId()),
            id(link.phaseId()), id(link.milestoneId()))).toList();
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

    private record Attribution(String goalId, String phaseId, String milestoneId) {
    }
}
