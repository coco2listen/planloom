package com.planloom.snapshot.service;

import com.planloom.dayplan.service.DayPlanService;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.service.DayReviewService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.snapshot.mapper.SnapshotStateMapper;
import com.planloom.snapshot.model.entity.SnapshotState;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 用一个只读事务读取快照窗口的日计划、复盘与执行事实。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SnapshotContentService {
    private final SnapshotStateMapper state;
    private final DayPlanService plans;
    private final DayReviewService reviews;
    private final BusinessDayService days;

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
    public Content read(Instant now) {
        SnapshotState basis = state.selectById(1L);
        LocalDate today = days.currentDate(now);
        List<DayReviewVO> dates = Stream.concat(firstDate(today).datesUntil(today.plusDays(1)),
            plans.publishedDatesAfter(today).stream()).map(date -> reviews.forSnapshot(date, now)).toList();
        return new Content(basis, now, today, days.day(today).zone(), dates);
    }

    static LocalDate firstDate(LocalDate today) {
        return today.minusDays(6);
    }
}
