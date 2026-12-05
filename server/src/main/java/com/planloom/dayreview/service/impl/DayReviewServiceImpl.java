package com.planloom.dayreview.service.impl;

import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.dayreview.mapper.DayReviewMapper;
import com.planloom.dayreview.mapper.DayReviewMapper.ReviewRow;
import com.planloom.dayreview.model.vo.DayReviewItemVO;
import com.planloom.dayreview.model.vo.DayReviewSummaryVO;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.service.DayNoteService;
import com.planloom.dayreview.service.DayReviewService;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayRelation;
import com.planloom.settings.model.vo.BusinessDayVO;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在同一个 SQLite 读快照中聚合复盘的计划版本与执行事实。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DayReviewServiceImpl implements DayReviewService {
    private final DayPlanService plans;
    private final DayReviewMapper reviews;
    private final DayNoteService notes;
    private final Clock clock;

    @Override
    public DayReviewVO review(LocalDate date) {
        return aggregate(date, plans.readForReview(date, clock.instant()));
    }

    private DayReviewVO aggregate(LocalDate date, DayPlanVO plan) {
        if (plan.day().relation() == DayRelation.FUTURE) {
            return new DayReviewVO(dayView(plan.day()), null,
                new DayReviewSummaryVO(null, 0, 0, 0, null, 0, 0, 0, null),
                List.of(), List.of(), null, List.of(), notes.read(date).items());
        }
        List<ReviewRow> rows = reviews.review(date.toString(), plan.formalPlan() != null);
        ReviewRow totals = rows.getFirst();
        List<ExecutionSegmentVO> owned = ownedSegments(plan);
        Stream<ExecutionSegmentVO> additional = rows.stream().filter(row -> row.segmentId() != null)
            .map(row -> segment(date, row));
        List<ExecutionSegmentVO> segments = Stream.concat(
            owned.stream().filter(segment -> segment.businessDate().equals(date)), additional)
            .sorted(Comparator.comparing(ExecutionSegmentVO::startedAt)
                .thenComparingLong(segment -> Long.parseLong(segment.segmentId())))
            .toList();
        ExecutionSegmentVO timer = Stream.concat(segments.stream(), owned.stream())
            .filter(DayReviewServiceImpl::isRunning).findFirst().orElse(null);
        DayReviewSummaryVO summary = new DayReviewSummaryVO(totals.plannedMinutes(), totals.plannedSeconds(),
            totals.unplannedSeconds(), totals.totalSeconds(), totals.reviewSeconds(), totals.itemsWithRecords(),
            totals.unplannedActivityCount(), totals.unfinishedCount(), offset(totals.unfinishedSince()));
        List<DayReviewItemVO> items = plan.items().stream().map(item -> new DayReviewItemVO(item,
            item.execution().actualSeconds() == null ? null
                : item.execution().actualSeconds() - item.plannedMinutes() * 60L))
            .toList();
        return new DayReviewVO(dayView(plan.day()), plan.formalPlan(), summary, items,
            plan.unplannedActivities(), timer, segments, notes.read(date).items());
    }

    private static ExecutionSegmentVO segment(LocalDate date, ReviewRow row) {
        LocalDate ownerDate = LocalDate.parse(row.ownerDate());
        return new ExecutionSegmentVO(date, date.equals(ownerDate) ? null : ownerDate, offset(row.endedAt()),
            Long.toString(row.ownerId()), row.ownerName(),
            row.planned() ? SegmentOwnerType.PLAN_ITEM : SegmentOwnerType.UNPLANNED_ACTIVITY,
            Long.toString(row.segmentId()), offset(row.startedAt()),
            row.endedAt() == null ? SegmentState.RUNNING : SegmentState.ENDED, 0L, row.voidSource(),
            row.voidSource() != null);
    }

    private static OffsetDateTime offset(Long millis) {
        return millis == null ? null : Instant.ofEpochMilli(millis).atOffset(ZoneOffset.UTC);
    }

    private static BusinessDayVO dayView(BusinessDayVO day) {
        return new BusinessDayVO(
            day.allowedActions().stream().filter(action -> action != DayAction.CREATE_PLAN_ITEM).toList(),
            day.blockedActions().stream().filter(action -> action.action() != DayAction.CREATE_PLAN_ITEM)
                .toList(),
            day.businessDate(), day.endAt(), day.planLayerFrozen(), day.relation(), day.scheduleConfigured(),
            day.startAt(), day.zoneId());
    }

    private static List<ExecutionSegmentVO> ownedSegments(DayPlanVO plan) {
        return Stream.concat(plan.items().stream().flatMap(item -> item.execution().segments().stream()),
            plan.unplannedActivities().stream().flatMap(activity -> activity.segments().stream())).toList();
    }

    private static boolean isRunning(ExecutionSegmentVO segment) {
        return !segment.voided() && segment.state() == SegmentState.RUNNING;
    }

}
