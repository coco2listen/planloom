package com.planloom.goal.service;

import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.goal.model.dto.CreateMilestoneDTO;
import com.planloom.goal.model.dto.CreatePhaseDTO;
import com.planloom.goal.model.dto.UpdateGoalDTO;
import com.planloom.goal.model.dto.UpdateInfoDTO;
import com.planloom.goal.model.dto.UpdateMilestoneDTO;
import com.planloom.goal.model.dto.UpdatePhaseDTO;
import com.planloom.goal.model.vo.GoalUpdateResultVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.model.vo.PhaseVO;

/**
 * 目标、阶段与里程碑的普通写入。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface GoalEditService {
    /**
     * 按字段合并目标属性。
     *
     * @param goalId 目标标识
     * @param input 请求内容
     * @param key 幂等键
     * @param mcp 是否经 MCP 提交
     * @return 目标属性与影响提示
     */
    public Receipt<GoalUpdateResultVO> updateGoal(long goalId, UpdateGoalDTO input, String key, boolean mcp);

    /**
     * 追加未开始阶段并校验目标路线。
     *
     * @param goalId 目标标识
     * @param input 请求内容
     * @param key 幂等键
     * @return 新阶段
     */
    public PhaseVO createPhase(long goalId, CreatePhaseDTO input, String key);

    /**
     * 经 MCP 修改阶段普通属性。
     *
     * @param phaseId 阶段标识
     * @param input 请求内容
     * @param key 幂等键
     * @return 更新后的阶段
     */
    public Receipt<PhaseVO> updatePhase(long phaseId, UpdatePhaseDTO input, String key);

    /**
     * 经 Web 修改阶段名称和说明。
     *
     * @param phaseId 阶段标识
     * @param input 请求内容
     * @param key 幂等键
     * @return 更新后的阶段
     */
    public Receipt<PhaseVO> updatePhaseInfo(long phaseId, UpdateInfoDTO input, String key);

    /**
     * 经 MCP 新建里程碑。
     *
     * @param goalId 目标标识
     * @param input 请求内容
     * @param key 幂等键
     * @return 新里程碑
     */
    public MilestoneVO createMilestone(long goalId, CreateMilestoneDTO input, String key);

    /**
     * 经 MCP 修改里程碑普通属性。
     *
     * @param milestoneId 里程碑标识
     * @param input 请求内容
     * @param key 幂等键
     * @return 更新后的里程碑
     */
    public Receipt<MilestoneWriteOutcomeVO> updateMilestone(long milestoneId, UpdateMilestoneDTO input, String key);

    /**
     * 经 Web 修改里程碑名称和说明。
     *
     * @param milestoneId 里程碑标识
     * @param input 请求内容
     * @param key 幂等键
     * @return 更新后的里程碑
     */
    public Receipt<MilestoneVO> updateMilestoneInfo(long milestoneId, UpdateInfoDTO input, String key);
}
