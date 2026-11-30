package com.planloom.dayreview.service.impl;

import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.dayreview.mapper.DayReviewMapper;
import com.planloom.dayreview.mapper.DayReviewMapper.Confirmation;
import com.planloom.dayreview.model.enums.PendingCheckKind;
import com.planloom.dayreview.model.vo.DayReviewConfirmationStateVO;
import com.planloom.dayreview.model.vo.DayReviewConfirmationVO;
import com.planloom.dayreview.model.vo.DayReviewItemVO;
import com.planloom.dayreview.model.vo.DayReviewSummaryVO;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.model.vo.PendingCheckVO;
import com.planloom.dayreview.service.DayReviewService;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayRelation;
import com.planloom.settings.model.vo.BusinessDayVO;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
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
    private static final String CONFIRM_OPERATION = "confirmDayReview";
    private static final String REVIEW_RESOURCE_TYPE = "DAY_REVIEW";

    private final DayPlanService plans;
    private final ExecutionService execution;
    private final BusinessDayService days;
    private final DayReviewMapper reviews;
    private final AuditService audit;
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
        return new DayReviewVO(dayView(plan.day(), mcp), plan.formalPlan(), pendingChecks(plan.items(), timer), summary,
            items, plan.unplannedActivities(), timer, confirmationState(date, plan, segments));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DayReviewConfirmationVO> confirm(LocalDate date, String key) {
        String scope = date.toString();
        Replay<DayReviewConfirmationVO> replay = audit.replay(key, CONFIRM_OPERATION, false, null, scope,
            record -> new DayReviewConfirmationVO(LocalDate.ofEpochDay(record.resourceId()),
                at(reviews.confirmation(scope).confirmedAt())));
        if (replay != null) {
            return replay;
        }
        Instant now = clock.instant();
        if (date.isAfter(days.currentDate(now))) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.DATE_NOT_OPEN, "未来日期不可确认复盘");
        }
        Confirmation existing = reviews.confirmation(scope);
        if (existing != null) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DAY_REVIEW_ALREADY_CONFIRMED,
                "该业务日期的复盘已确认", problem -> problem.setDayReviewConfirmedAt(at(existing.confirmedAt())));
        }
        days.fix(date);
        long operationId = audit.operation(CONFIRM_OPERATION, false, now);
        reviews.insertConfirmation(scope, now.toEpochMilli(), operationId);
        int status = HttpStatus.CREATED.value();
        audit.record(key, CONFIRM_OPERATION, false, null, scope, status, REVIEW_RESOURCE_TYPE, date.toEpochDay(),
            operationId, now);
        return new Replay<>(status, new DayReviewConfirmationVO(date, at(now.toEpochMilli())));
    }

    private DayReviewConfirmationStateVO confirmationState(LocalDate date, DayPlanVO plan,
        List<ExecutionSegmentVO> segments) {
        String day = date.toString();
        Confirmation row = reviews.confirmation(day);
        if (row == null) {
            return null;
        }
        Map<String, Set<Long>> entities = HashMap.newHashMap(4);
        addEntities(entities, "PLAN_ITEM_EXECUTION", plan.items().stream().map(DayPlanItemVO::planItemId));
        addEntities(entities, "UNPLANNED_ACTIVITY",
            plan.unplannedActivities().stream().map(UnplannedActivityVO::unplannedActivityId));
        addEntities(entities, "QUICK_FEEDBACK", plan.items().stream()
            .flatMap(item -> item.execution().quickFeedback().stream()).map(QuickFeedbackVO::quickFeedbackId));
        addEntities(entities, "EXECUTION_SEGMENT", Stream.concat(ownedSegments(plan), segments.stream())
            .map(ExecutionSegmentVO::segmentId));

        Long executionUpdate = entities.isEmpty() ? null : reviews.lastExecutionUpdate(entities, row);
        Long executionDeletion = reviews.lastExecutionDeletion(day, row);
        Long passUpdate = reviews.lastPassUpdate(day, row);
        OffsetDateTime last = Stream.of(executionUpdate, executionDeletion, passUpdate).filter(Objects::nonNull)
            .max(Long::compare).map(DayReviewServiceImpl::at).orElse(null);
        return new DayReviewConfirmationStateVO(at(row.confirmedAt()), last != null, last);
    }

    private static void addEntities(Map<String, Set<Long>> entities, String type, Stream<String> ids) {
        Set<Long> values = ids.map(Long::parseLong).collect(Collectors.toSet());
        if (!values.isEmpty()) {
            entities.put(type, values);
        }
    }

    private static OffsetDateTime at(long millis) {
        return Instant.ofEpochMilli(millis).atOffset(ZoneOffset.UTC);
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
