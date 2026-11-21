package com.planloom.snapshot.service.impl;

import com.planloom.dayplan.service.DayPlanService;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.service.DayReviewService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.snapshot.mapper.SnapshotStateMapper;
import com.planloom.snapshot.model.entity.SnapshotState;
import com.planloom.snapshot.service.SnapshotContentService;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 用一个只读事务读取快照窗口。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
class SnapshotContentServiceImpl implements SnapshotContentService {
    private final SnapshotStateMapper state;
    private final DayPlanService plans;
    private final DayReviewService reviews;
    private final BusinessDayService days;

    @Override
    public Content read(Instant now) {
        SnapshotState basis = state.selectById(1L);
        LocalDate today = days.currentDate(now);
        List<DayReviewVO> dates = Stream.concat(SnapshotContentService.firstDate(today).datesUntil(today.plusDays(1)),
            plans.publishedDatesAfter(today).stream()).map(date -> reviews.forSnapshot(date, now)).toList();
        return new Content(basis, now, today, days.day(today).zone(), dates);
    }
}
