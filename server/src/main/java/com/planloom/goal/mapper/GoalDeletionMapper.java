package com.planloom.goal.mapper;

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
     * @param id 目标标识
     * @return 已归属于目标的全部执行时段
     */
    List<Investment> investments(long id);

    /**
     * @param id 目标标识
     * @return 以目标为来源或去向的归属更正
     */
    List<Long> corrections(long id);

    /**
     * @param id 目标标识
     * @return 目标达成确认与撤销历史
     */
    List<Acceptance> completions(long id);

    /**
     * @param ids 成果条件标识的 JSON 数组
     * @return 成果证明标识，包括已撤回证明
     */
    List<Long> proofs(String ids);

    /**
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
