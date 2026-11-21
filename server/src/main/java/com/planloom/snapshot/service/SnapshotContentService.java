package com.planloom.snapshot.service;

import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.snapshot.model.entity.SnapshotState;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/**
 * 用一个只读事务读取快照窗口的日计划、复盘与执行事实。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface SnapshotContentService {
    /**
     * 一份只读快照内容及其一致读取的状态依据。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record Content(SnapshotState basis, Instant generatedAt, LocalDate today, ZoneId zone,
        List<DayReviewVO> dates) {
    }

    /**
     * 确定窗口并按日期读取已保存事实。包含当前业务日期前六日以及已发布未来计划。
     *
     * @param now 本次生成采样的时刻
     * @return 同一个 SQLite 读快照中的状态与内容
     */
    public Content read(Instant now);

    /**
     * 从当前业务日期向前数六日，统一快照读取和复盘刷新范围。
     *
     * @param today 快照使用的业务日期
     * @return 窗口最早包含的日期
     */
    public static LocalDate firstDate(LocalDate today) {
        return today.minusDays(6);
    }
}
