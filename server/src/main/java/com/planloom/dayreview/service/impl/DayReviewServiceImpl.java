package com.planloom.dayreview.service.impl;

import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.dayreview.mapper.DayReviewMapper;
import com.planloom.dayreview.model.entity.DayReviewConfirmation;
import com.planloom.dayreview.model.vo.DayReviewItemVO;
import com.planloom.dayreview.model.vo.DayReviewSummaryVO;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.service.DayNoteService;
import com.planloom.dayreview.service.DayReviewService;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayRelation;
import com.planloom.settings.model.vo.BusinessDayVO;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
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
    private final ExecutionService execution;
    private final DayReviewMapper reviews;
    private final DayNoteService notes;
    private final Clock clock;

    @Override
    public DayReviewVO review(LocalDate date, boolean mcp) {
        return aggregate(date, mcp, plans.readForReview(date, mcp, clock.instant()));
    }

    private DayReviewVO aggregate(LocalDate date, boolean mcp, DayPlanVO plan) {
        List<ExecutionSegmentVO> segments = plan.day().relation() == DayRelation.FUTURE ? List.of()
            : execution.executionSegmentsOn(date);
        List<ExecutionSegmentVO> valid = segments.stream().filter(segment -> !segment.voided()).toList();
        List<ExecutionSegmentVO> plannedSegments = valid.stream()
            .filter(segment -> segment.ownerType() == SegmentOwnerType.PLAN_ITEM).toList();
        List<ExecutionSegmentVO> unplannedSegments = valid.stream()
            .filter(segment -> segment.ownerType() == SegmentOwnerType.UNPLANNED_ACTIVITY).toList();
        ExecutionSegmentVO actualTimer =
            valid.stream().filter(DayReviewServiceImpl::isRunning).findFirst().orElse(null);
        ExecutionSegmentVO timer = actualTimer != null ? actualTimer
            : ownedSegments(plan).filter(DayReviewServiceImpl::isRunning).findFirst().orElse(null);
        Long plannedMinutes = plan.formalPlan() == null ? null
            : plan.items().stream().mapToLong(DayPlanItemVO::plannedMinutes).sum();
        long plannedMillis = endedMillis(plannedSegments);
        long unplannedMillis = endedMillis(unplannedSegments);
        long itemsWithRecords = plannedSegments.stream().filter(segment -> segment.endedAt() != null)
            .map(ExecutionSegmentVO::ownerId).distinct().count();
        long activityCount = Stream.concat(
            plan.unplannedActivities().stream().filter(activity -> !activity.voided())
                .map(UnplannedActivityVO::unplannedActivityId),
            unplannedSegments.stream().map(ExecutionSegmentVO::ownerId)).distinct().count();
        DayReviewSummaryVO summary = new DayReviewSummaryVO(plannedMinutes, plannedMillis / 1_000,
            unplannedMillis / 1_000, (plannedMillis + unplannedMillis) / 1_000, itemsWithRecords, activityCount,
            actualTimer == null ? 0 : 1, actualTimer == null ? null : actualTimer.startedAt());
        List<DayReviewItemVO> items = plan.items().stream().map(item -> new DayReviewItemVO(item,
            item.execution().actualSeconds() == null ? null
                : item.execution().actualSeconds() - item.plannedMinutes() * 60L))
            .toList();
        DayReviewConfirmation confirmation = reviews.selectById(date.toString());
        return new DayReviewVO(dayView(plan.day(), mcp), plan.formalPlan(), summary, items,
            plan.unplannedActivities(), timer, segments,
            confirmation == null ? null : Instant.ofEpochMilli(confirmation.confirmedAt()).atOffset(ZoneOffset.UTC),
            notes.read(date).items());
    }

    private static BusinessDayVO dayView(BusinessDayVO day, boolean mcp) {
        return new BusinessDayVO(
            mcp ? List.of()
                : day.allowedActions().stream().filter(action -> action != DayAction.CREATE_PLAN_ITEM).toList(),
            mcp ? List.of()
                : day.blockedActions().stream().filter(action -> action.action() != DayAction.CREATE_PLAN_ITEM)
                    .toList(),
            day.businessDate(), day.endAt(), day.planLayerFrozen(), day.relation(), day.scheduleConfigured(),
            day.startAt(), day.zoneId());
    }

    private static Stream<ExecutionSegmentVO> ownedSegments(DayPlanVO plan) {
        return Stream.concat(plan.items().stream().flatMap(item -> item.execution().segments().stream()),
            plan.unplannedActivities().stream().flatMap(activity -> activity.segments().stream()));
    }

    private static boolean isRunning(ExecutionSegmentVO segment) {
        return !segment.voided() && segment.state() == SegmentState.RUNNING;
    }

    private static long endedMillis(List<ExecutionSegmentVO> segments) {
        return segments.stream().filter(segment -> segment.endedAt() != null)
            .mapToLong(segment -> Duration.between(segment.startedAt(), segment.endedAt()).toMillis()).sum();
    }
}
