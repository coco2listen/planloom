package com.planloom.task.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.task.model.dto.AttributionCorrectionScopeDTO;
import com.planloom.task.model.dto.CorrectTaskAttributionDTO;
import com.planloom.task.model.vo.AttributionCorrectionPreviewVO;
import com.planloom.task.model.vo.TaskAttributionWriteOutcomeVO;

/**
 * Web 确认与 MCP 提交历史归属更正的入口。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskAttributionCorrectionService {
    /**
     * 读取该任务指定业务日期范围内的预计投入变化。
     *
     * @param id 任务标识
     * @param request 更正范围及任务版本
     * @return 根据当前时段事实计算的变更影响
     */
    public AttributionCorrectionPreviewVO preview(long id, AttributionCorrectionScopeDTO request);

    /**
     * 校验请求渠道并确认更正或发起待确认提议。
     *
     * @param id 任务标识
     * @param request 更正范围、版本与渠道字段
     * @param key 幂等键
     * @param mcp 是否从 MCP 发起
     * @return Web 写入结果或 MCP 待确认变更
     * @throws BusinessException 预览过期、版本冲突或归属无效
     */
    public TaskAttributionWriteOutcomeVO correct(long id, CorrectTaskAttributionDTO request, String key, boolean mcp);
}
