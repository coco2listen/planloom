package com.planloom.dayreview.service;

import com.planloom.dayreview.model.vo.DayReviewVO;
import java.time.LocalDate;

/**
 * 读取业务日期的复盘事实。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface DayReviewService {
    /**
     * 读取所选业务日期的正式计划、有效投入和待核对事项。
     *
     * @param date 业务日期
     * @param mcp 是否为 MCP 请求
     * @return 复盘聚合数据，未来日期可由业务日状态识别
     */
    public DayReviewVO review(LocalDate date, boolean mcp);
}
