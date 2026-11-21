package com.planloom.dayreview.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.dayreview.model.vo.DayReviewConfirmationVO;
import com.planloom.dayreview.model.vo.DayReviewVO;
import java.time.Instant;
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

    /**
     * 在一次跨业务日期读取中复用调用方采样的时刻。
     *
     * @param date 业务日期
     * @param mcp 是否为 MCP 请求
     * @param now 本次读取的业务时刻
     * @return 复盘聚合数据
     */
    public DayReviewVO review(LocalDate date, boolean mcp, Instant now);

    /**
     * 记录业务日期的首次复盘确认及幂等结果。
     *
     * @param date 待确认的业务日期
     * @param key 本次请求的幂等键
     * @return 原 HTTP 状态与不可变的确认结果
     */
    public Replay<DayReviewConfirmationVO> confirm(LocalDate date, String key);
}
