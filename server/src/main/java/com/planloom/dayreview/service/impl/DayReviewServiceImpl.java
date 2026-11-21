package com.planloom.dayreview.service.impl;

import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.dayreview.model.enums.PendingCheckKind;
import com.planloom.dayreview.model.vo.DayReviewItemVO;
import com.planloom.dayreview.model.vo.DayReviewSummaryVO;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.model.vo.PendingCheckVO;
import com.planloom.dayreview.service.DayReviewService;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.vo.BusinessDayVO;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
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
    private final Clock clock;

    @Override
    public DayReviewVO review(LocalDate date, boolean mcp) {
        Instant now = clock.instant();
        DayPlanVO plan = plans.readForReview(date, mcp, now);
        Stream<ExecutionSegmentVO> planned = plan.items().stream()
            .flatMap(item -> item.execution().segments().stream()).filter(segment -> !segment.voided());
        Stream<ExecutionSegmentVO> unplanned =
            plan.unplannedActivities().stream().filter(activity -> !activity.voided())
                .flatMap(activity -> activity.segments().stream()).filter(segment -> !segment.voided());
        List<ExecutionSegmentVO> plannedSegments = planned.toList();
        List<ExecutionSegmentVO> unplannedSegments = unplanned.toList();
        List<ExecutionSegmentVO> timers = Stream.concat(plannedSegments.stream(), unplannedSegments.stream())
            .filter(segment -> segment.state() == SegmentState.RUNNING).toList();
        ExecutionSegmentVO timer = timers.isEmpty() ? null : timers.getFirst();
        Long plannedMinutes = plan.formalPlan() == null ? null
            : plan.items().stream().mapToLong(DayPlanItemVO::plannedMinutes).sum();
        long plannedMillis = endedMillis(plannedSegments);
        long unplannedMillis = endedMillis(unplannedSegments);
        long itemsWithRecords = plan.items().stream().filter(item -> item.execution().actualSeconds() != null).count();
        long activityCount = plan.unplannedActivities().stream().filter(activity -> !activity.voided()).count();
        DayReviewSummaryVO summary = new DayReviewSummaryVO(plannedMinutes, plannedMillis / 1_000,
            unplannedMillis / 1_000, (plannedMillis + unplannedMillis) / 1_000, itemsWithRecords, activityCount,
            timers.size(), timer == null ? null : timer.startedAt());
        List<DayReviewItemVO> items = plan.items().stream().map(item -> new DayReviewItemVO(item,
            item.execution().actualSeconds() == null ? null
                : item.execution().actualSeconds() - item.plannedMinutes() * 60L))
            .toList();
        return new DayReviewVO(dayView(plan.day(), mcp), plan.formalPlan(), pendingChecks(plan.items(), timer), summary,
            items, plan.unplannedActivities(), timer);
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

    private static List<PendingCheckVO> pendingChecks(List<DayPlanItemVO> items, ExecutionSegmentVO timer) {
        List<PendingCheckVO> checks = new ArrayList<>();
        if (timer != null) {
            checks.add(new PendingCheckVO(PendingCheckKind.RUNNING_TIMER, timer.ownerType(), timer.ownerId(),
                timer.ownerName(), timer));
        }
        for (DayPlanItemVO item : items) {
            if (item.execution().status() != ExecutionStatus.IN_PROGRESS || hasTimer(item, timer)) {
                continue;
            }
            ExecutionSegmentVO latest = item.execution().segments().stream().filter(segment -> !segment.voided())
                .max(Comparator.comparing(ExecutionSegmentVO::startedAt)).orElse(null);
            checks.add(new PendingCheckVO(PendingCheckKind.IN_PROGRESS_ITEM, SegmentOwnerType.PLAN_ITEM,
                item.planItemId(), item.title(), latest));
        }
        return List.copyOf(checks);
    }

    private static boolean hasTimer(DayPlanItemVO item, ExecutionSegmentVO timer) {
        return timer != null && timer.ownerType() == SegmentOwnerType.PLAN_ITEM
            && timer.ownerId().equals(item.planItemId());
    }

    private static long endedMillis(List<ExecutionSegmentVO> segments) {
        return segments.stream().filter(segment -> segment.endedAt() != null)
            .mapToLong(segment -> Duration.between(segment.startedAt(), segment.endedAt()).toMillis()).sum();
    }
}
