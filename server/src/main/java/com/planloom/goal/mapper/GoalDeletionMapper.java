package com.planloom.goal.mapper;

import com.planloom.goal.mapper.RouteDeletionMapper.Condition;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 查询仍阻止目标删除的业务事实和关联路线。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface GoalDeletionMapper {
    /**
     * 按路线标识读取可随目标删除的成果条件。
     *
     * @param phases 阶段标识 JSON 数组
     * @param milestones 里程碑标识 JSON 数组
     * @return 包括退役记录的成果条件
     */
    List<Condition> conditions(@Param("phases") String phases, @Param("milestones") String milestones);

    /**
     * 收集需要保留的目标完成确认记录。
     *
     * @param id 目标标识
     * @return 目标达成确认与撤销历史
     */
    List<Acceptance> completions(long id);

    /**
     * 检查成果条件是否有已记载的证明。
     *
     * @param ids 成果条件标识的 JSON 数组
     * @return 成果证明标识，包括已撤回证明
     */
    List<Long> proofs(String ids);

    /**
     * 收集目标路线的验收历史。
     *
     * @param type 实体类型
     * @param ids 实体标识的 JSON 数组
     * @return 被验收或撤销验收的实体及操作时刻
     */
    List<Acceptance> acceptances(@Param("type") String type, @Param("ids") String ids);

    /** 删除阻断所需的确认历史。 */
    record Acceptance(long operationId, long occurredAt) {
    }
}
