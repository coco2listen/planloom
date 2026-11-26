package com.planloom.goal.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.goal.model.dto.MajorActionDTO;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalStatusImpactVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.MilestoneStatusImpactVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.service.GoalLifecycleCore.Action;

/**
 * Web 生命周期写入和 MCP 提议的事务入口。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface GoalLifecycleService {
    /**
     * 预览目标生命周期操作的当前影响。
     *
     * @param id 目标标识
     * @param action 准备执行的动作
     * @param request 当前版本
     * @return 当前目标变更影响
     */
    public GoalStatusImpactVO previewGoal(long id, Action action, VersionedActionDTO request);

    /**
     * 预览里程碑生命周期操作的当前影响。
     *
     * @param id 里程碑标识
     * @param action 准备执行的动作
     * @param request 当前版本
     * @return 当前里程碑变更影响
     */
    public MilestoneStatusImpactVO previewMilestone(long id, Action action, VersionedActionDTO request);

    /**
     * 直接执行目标状态转换或经 MCP 提议。
     *
     * @param id 目标标识
     * @param action 要执行的动作
     * @param request 请求参数
     * @param key 幂等键
     * @param mcp 是否为 MCP
     * @return 直接执行结果或待确认提议
     */
    public GoalWriteOutcomeVO goal(long id, Action action, MajorActionDTO request, String key, boolean mcp);

    /**
     * 直接执行里程碑状态转换或经 MCP 提议。
     *
     * @param id 里程碑标识
     * @param action 要执行的动作
     * @param request 请求参数
     * @param key 幂等键
     * @param mcp 是否为 MCP
     * @return 直接执行结果或待确认提议
     */
    public MilestoneWriteOutcomeVO milestone(long id, Action action, MajorActionDTO request, String key, boolean mcp);

    /**
     * 归档或取消归档目标。
     *
     * @param id 目标标识
     * @param archive 是否归档
     * @param request 当前版本
     * @param key 幂等键
     * @return 写入后的目标
     */
    public GoalHeaderVO archive(long id, boolean archive, VersionedActionDTO request, String key);

    /**
     * 按原始请求核实目标归档操作是否已提交。
     *
     * @param id 目标标识
     * @param archive 是否归档
     * @param request 原请求
     * @param key 原幂等键
     * @return 匹配回执对应的当前目标，未找到回执时返回 null
     */
    public GoalHeaderVO archiveResult(long id, boolean archive, VersionedActionDTO request, String key);

}
