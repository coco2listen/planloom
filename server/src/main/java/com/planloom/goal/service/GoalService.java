package com.planloom.goal.service;

import com.planloom.goal.model.dto.CreateGoalDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.vo.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.model.vo.GoalListVO;

/**
 * 目标路线创建与聚合读取。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface GoalService {
    /**
     * 原子创建初始目标路线并记录请求标识映射。
     *
     * @param input 创建内容
     * @param key 幂等键
     * @return 目标详情和正式标识映射
     * @throws com.planloom.common.exception.BusinessException 幂等、引用或阶段图约束失败时
     */
    public GoalCreatedVO create(CreateGoalDTO input, String key);

    /**
     * 在同一只读事务中聚合目标详情。
     *
     * @param id 目标标识
     * @param mcp 是否通过 MCP 调用
     * @return 目标详情与进度
     * @throws com.planloom.common.exception.BusinessException 目标不存在时
     */
    public GoalDetailVO detail(long id, boolean mcp);

    /**
     * 按当前业务日筛选与排序目标。
     *
     * @param filters 名称、状态、优先级、截止日期、归档与排序条件
     * @return 目标列表与总数
     */
    public GoalListVO list(GoalListQueryDTO filters);
}
