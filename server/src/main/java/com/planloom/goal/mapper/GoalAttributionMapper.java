package com.planloom.goal.mapper;

import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

/**
 * 任务归属引用所需的目标路线摘要。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface GoalAttributionMapper {
    /**
     * 批量读取目标的名称和状态。
     *
     * @param ids 目标标识 JSON 列表
     * @return 目标摘要
     */
    @Select("SELECT id, name, status FROM goal WHERE deleted_at IS NULL AND id IN (SELECT value FROM json_each(#{ids}))")
    List<GoalRow> goals(String ids);

    /**
     * 批量查询目标的永久删除记录。
     *
     * @param ids 目标标识 JSON 列表
     * @return 有永久删除记录的目标标识
     */
    @Select("""
        SELECT entity_id FROM deletion_record WHERE entity_type = 'GOAL' AND field_name IS NULL
          AND entity_id IN (SELECT value FROM json_each(#{ids}))
        """)
    public List<Long> deletedGoals(String ids);

    /**
     * 批量读取指定阶段及其所属目标。
     *
     * @param ids 阶段标识 JSON 列表
     * @return 阶段摘要
     */
    @Select("SELECT id, goal_id, name, status FROM phase WHERE id IN (SELECT value FROM json_each(#{ids}))")
    List<PhaseRow> phases(String ids);

    /**
     * 批量读取指定里程碑及其所属目标与阶段。
     *
     * @param ids 里程碑标识 JSON 列表
     * @return 里程碑摘要
     */
    @Select("""
        SELECT id, goal_id, phase_id, name, status FROM milestone
        WHERE id IN (SELECT value FROM json_each(#{ids}))
        """)
    List<MilestoneRow> milestones(String ids);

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
