package com.planloom.dayplan.service;

import com.planloom.audit.service.AuditService.OperationResult;
import com.planloom.dayplan.model.dto.DayPlanReplanDTO;
import com.planloom.dayplan.model.dto.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.vo.DayPlanReplanVO;
import com.planloom.dayplan.model.vo.CreateDayPlanVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.PlanItemChangeVO;
import com.planloom.dayplan.model.vo.PlanVersionPageVO;
import java.time.Instant;
import java.time.LocalDate;

/**
 * 提供日计划读取和正式计划版本管理能力。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface DayPlanService {
    /**
     * 创建下一业务日的正式计划首版。
     *
     * @param date 目标业务日期
     * @param request 已确认的完整计划项
     * @return 新建的正式首版结果
     * @throws com.planloom.common.exception.BusinessException 日期、作息或排程不合法，或正式计划已存在
     */
    public CreateDayPlanVO createDayPlan(LocalDate date, CreateDayPlanDTO request);

    /**
     * 读取同一业务日期的作息、正式计划和执行情况。
     *
     * @param date 目标业务日期
     * @param mcp 是否为 MCP 调用，用于生成该渠道的操作提示
     * @return 日计划页聚合数据
     */
    public DayPlanVO dayPlan(LocalDate date, boolean mcp);

    /**
     * 使用复盘的事务时刻读取同一个正式计划版本与执行记录。
     *
     * @param date 所选业务日期
     * @param mcp 是否为 MCP 调用
     * @param now 本次复盘读取使用的时刻
     * @return 用于复盘聚合的正式计划、执行记录和业务日
     */
    public DayPlanVO readForReview(LocalDate date, boolean mcp, Instant now);

    /**
     * 读取正式计划当前版本中的计划项及其执行信息。
     *
     * @param id 计划项标识
     * @return 计划项及执行层数据
     * @throws com.planloom.common.exception.BusinessException 找不到计划或该项不在其当前版本中时
     */
    public DayPlanItemVO item(long id);

    /**
     * 读取指定渠道的正式计划项和执行信息。
     *
     * @param id 计划项标识
     * @param mcp 是否为 MCP 渠道
     * @param now 本次请求的业务时刻
     * @return 当前正式计划项视图
     */
    public DayPlanItemVO item(long id, boolean mcp, Instant now);

    /**
     * 读取已提交的 MCP 操作所对应的当前正式计划项。
     *
     * @param id 原操作的计划项标识
     * @param now 本次请求的时钟采样
     * @return 当前项，已移出时为 {@code null}
     * @throws com.planloom.common.exception.BusinessException 计划项标识不存在或没有对应正式计划时
     */
    public DayPlanItemVO itemForMcpWrite(long id, Instant now);

    /**
     * 按版本号倒序读取相邻版本差异和完整计划快照。
     *
     * @param date 目标业务日期
     * @param before 上一页返回的排他游标，{@code null} 表示从最新记录开始
     * @param limit 本页最多返回的记录数
     * @return 版本历史和下一页游标
     * @throws com.planloom.common.exception.BusinessException 正式计划存在且游标无效时
     */
    public PlanVersionPageVO planHistory(LocalDate date, String before, int limit);

    /**
     * 新增正式计划项、初始化执行层并保存新的计划版本。
     *
     * @param date 目标业务日期
     * @param request 计划基准版本、新计划项类型、活动标签和时段
     * @return 新增计划项
     * @throws com.planloom.common.exception.BusinessException 计划不存在、已冻结、基准版本不存在或计划项数据无效时
     */
    public DayPlanItemVO createPlanItem(LocalDate date, CreatePlanItemDTO request);

    /**
     * 向下一个业务日期的正式计划提交单项变更。
     *
     * @param date 目标业务日期
     * @param request 计划项的排入、移动或移出
     * @return 操作标识及正式计划项
     */
    public OperationResult<PlanItemChangeVO> applyPlanItemChange(LocalDate date, PlanItemChangeDTO request);

    /**
     * 在一次写事务中提交用户确认的明天整天重排。
     *
     * @param date 目标业务日期
     * @param request 已确认的新增、移动和移出
     * @return 变更结果
     */
    public OperationResult<DayPlanReplanVO> applyDayPlanReplan(LocalDate date, DayPlanReplanDTO request);

    /**
     * 根据最新正式计划修改计划项时段，实际修改时保存新版本。
     *
     * @param item 计划项标识
     * @param request 新时段及可选的旧客户端基准版本
     * @return 更新后的计划项
     * @throws com.planloom.common.exception.BusinessException 计划项不存在、计划已冻结、时段已锁定或无效时
     */
    public DayPlanItemVO updatePlanItem(long item, UpdatePlanItemDTO request);

    /**
     * 从正式计划移除计划项并保存新版本，保留已有历史与执行记录。
     *
     * @param item 计划项标识
     * @param base 计划层基准版本
     * @return 更新后的正式计划概要
     * @throws com.planloom.common.exception.BusinessException 计划项不存在、计划已冻结、版本冲突或该项已有有效执行事实时
     */
    public FormalPlanSummaryVO deletePlanItem(long item, long base);

}
