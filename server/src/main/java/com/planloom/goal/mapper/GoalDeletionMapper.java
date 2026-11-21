package com.planloom.goal.mapper;

import com.planloom.goal.mapper.RouteDeletionMapper.Condition;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 查询目标永久删除时必须保留的业务事实。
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
     * 在详情读取时检查需要保留的投入或更正。
     *
     * @param id 目标标识
     * @return 是否存在物化投入归属或历史归属更正
     */
    boolean hasInvestmentOrCorrection(long id);

    /**
     * 收集按目标物化的执行时段。
     *
     * @param id 目标标识
     * @return 已归属于目标的全部执行时段
     */
    List<Investment> investments(long id);

    /**
     * 收集涉及目标的历史归属更正。
     *
     * @param id 目标标识
     * @return 以目标为来源或去向的归属更正
     */
    List<Long> corrections(long id);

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

    /** 删除阻断所需的时段事实，非有效结束时段没有时长。 */
    record Investment(long id, LocalDate businessDate, Long seconds) {
    }

    /** 删除阻断所需的确认历史。 */
    record Acceptance(long operationId, long occurredAt) {
    }
}
