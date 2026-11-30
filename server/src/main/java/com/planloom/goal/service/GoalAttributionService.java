package com.planloom.goal.service;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import java.util.Map;
import java.util.Set;

/**
 * 供任务模块批量解析目标及路线引用。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface GoalAttributionService {
    /**
     * 查询同一读视图中的目标、阶段和里程碑，并补读里程碑归入的阶段。
     *
     * @param goals 目标标识
     * @param phases 阶段标识
     * @param milestones 里程碑标识
     * @return 按标识索引的路线摘要
     */
    public References references(Set<Long> goals, Set<Long> phases, Set<Long> milestones);

    /**
     * 为持久化预览中的标识回读名称及永久删除状态。
     *
     * @param ids 目标标识
     * @return 按标识索引的预览引用
     */
    public Map<Long, PreviewRefVO> previewReferences(Set<Long> ids);

    /**
     * 用于当前归属校验及有效路径判定的批量事实。
     *
     * @author silas
     * @since 2026-11-20
     */
    record References(Map<Long, GoalRow> goals, Map<Long, PhaseRow> phases, Map<Long, MilestoneRow> milestones) {
    }

    /**
     * 用于解析任务归属的目标。
     *
     * @author silas
     * @since 2026-11-20
     */
    record GoalRow(long id, String name, Status status) {
    }

    /**
     * 用于解析任务归属的阶段。
     *
     * @author silas
     * @since 2026-11-20
     */
    record PhaseRow(long id, long goalId, String name, Phase.Status status) {
    }

    /**
     * 用于解析任务归属的里程碑。
     *
     * @author silas
     * @since 2026-11-20
     */
    record MilestoneRow(long id, long goalId, Long phaseId, String name, Milestone.Status status) {
    }
}
