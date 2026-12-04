package com.planloom.dayplan.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.audit.service.AuditService.ReplayRecord;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.WriteReceipt;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.exception.VersionConflictField;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.mapper.DayPlanMapper.Item;
import com.planloom.dayplan.mapper.DayPlanMapper;
import com.planloom.dayplan.mapper.DayPlanMapper.ItemSnapshot;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.mapper.PlanVersionItemMapper;
import com.planloom.dayplan.mapper.PlanVersionMapper;
import com.planloom.dayplan.model.dto.DayPlanReplanDTO;
import com.planloom.dayplan.model.dto.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.CreateDayPlanItemDTO;
import com.planloom.dayplan.model.dto.DelayedRestDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO.AddPlanItemChangeDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO.MovePlanItemChangeDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO.RemovePlanItemChangeDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.entity.BasePlanItemSnapshot;
import com.planloom.dayplan.model.entity.DayPlan;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.model.entity.PlanVersion;
import com.planloom.dayplan.model.entity.PlanVersionItem;
import com.planloom.dayplan.model.enums.PlanItemAction;
import com.planloom.dayplan.model.enums.PlanItemBlockReason;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.model.enums.PlanWorkIntent;
import com.planloom.dayplan.model.enums.PlanVersionChangeKind;
import com.planloom.dayplan.model.enums.PlanVersionOrigin;
import com.planloom.dayplan.model.enums.SchedulingConflictType;
import com.planloom.dayplan.model.vo.DayPlanReplanReceiptVO;
import com.planloom.dayplan.model.vo.CapacityConflictDetailVO;
import com.planloom.dayplan.model.vo.CreateDayPlanReceiptVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DelayedRestVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.DependencyConflictDetailVO;
import com.planloom.dayplan.model.vo.NotSchedulableConflictDetailVO;
import com.planloom.dayplan.model.vo.MissingBreakConflictDetailVO;
import com.planloom.dayplan.model.vo.TaskRefVO;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.FreeSlotVO;
import com.planloom.dayplan.model.vo.OccupationConflictDetailVO;
import com.planloom.dayplan.model.vo.PlanItemBlockedActionVO;
import com.planloom.dayplan.model.vo.PlanItemHintsVO;
import com.planloom.dayplan.model.vo.PlanItemChangeReceiptVO;
import com.planloom.dayplan.model.vo.PlanItemWriteResultVO;
import com.planloom.dayplan.model.vo.PlanVersionChangeVO;
import com.planloom.dayplan.model.vo.PlanVersionDraftOriginVO;
import com.planloom.dayplan.model.vo.PlanVersionItemVO;
import com.planloom.dayplan.model.vo.PlanVersionPageVO;
import com.planloom.dayplan.model.vo.PlanVersionVO;
import com.planloom.dayplan.model.vo.ScheduleTrackSegmentVO;
import com.planloom.dayplan.model.vo.SchedulingConflictVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.execution.model.enums.ExecutionFact;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionStatusCountsVO;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.repetition.model.dto.ReviewRefDTO;
import com.planloom.repetition.model.vo.ReviewRefVO;
import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.ReviewRoundVO;
import com.planloom.repetition.model.vo.ReviewRoundVO.RoundPlanItemVO;
import com.planloom.task.service.TaskQueryService.ReviewTaskFacts;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierPass;
import com.planloom.repetition.service.ReviewInvestmentService;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.repetition.service.ReviewRoundQueryService.PlanningRoundFacts;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ColorKey;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.EffectiveSlotVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayRelation;
import com.planloom.settings.model.vo.BusinessDayVO;
import com.planloom.settings.model.vo.DayBlockedActionVO;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import com.planloom.task.model.enums.NotSchedulableReason;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.PlanTaskFacts;
import com.planloom.task.model.vo.TaskDetailVO.PredecessorVO;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_UNAVAILABLE;
import static com.planloom.common.exception.ProblemCode.DATE_NOT_OPEN;
import static com.planloom.common.exception.ProblemCode.FIXED_OCCUPATION_OVERLAP;
import static com.planloom.common.exception.ProblemCode.INVALID_LOCAL_TIME;
import static com.planloom.common.exception.ProblemCode.NOT_FOUND;
import static com.planloom.common.exception.ProblemCode.NO_FORMAL_PLAN;
import static com.planloom.common.exception.ProblemCode.PLAN_ALREADY_PUBLISHED;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_HAS_EXECUTION_FACTS;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_TIME_RANGE_LOCKED;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_NOT_IN_CURRENT_PLAN;
import static com.planloom.common.exception.ProblemCode.PLAN_LAYER_FROZEN;
import static com.planloom.common.exception.ProblemCode.REFERENCE_INVALID;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_NOT_CONFIGURED;
import static com.planloom.common.exception.ProblemCode.SCHEDULING_CONFLICTS;
import static com.planloom.common.exception.ProblemCode.TASK_NOT_SCHEDULABLE;
import static com.planloom.common.exception.ProblemCode.START_OUTSIDE_BUSINESS_DATE;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static com.planloom.dayplan.service.DayPlanIds.id;

/**
 * 聚合日计划页面数据，并在事务中维护正式计划版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DayPlanServiceImpl implements DayPlanService {
    /**
     * 正式计划幂等记录使用的资源类型。
     */
    private static final String PLAN = "DAY_PLAN";
    /**
     * 正式计划项幂等记录使用的资源类型。
     */
    private static final String ITEM = "PLAN_ITEM";
    /** 整天重排的幂等操作名。 */
    private static final String APPLY_DAY_PLAN_REPLAN = "applyDayPlanReplan";
    /** 单项正式计划变更的幂等操作名。 */
    private static final String APPLY_PLAN_ITEM_CHANGE = "applyPlanItemChange";
    /** Web 排入计划项的幂等操作名。 */
    private static final String CREATE_PLAN_ITEM = "createPlanItem";
    /** Web 调整计划项的幂等操作名。 */
    private static final String UPDATE_PLAN_ITEM = "updatePlanItem";
    /** Web 移出计划项的幂等操作名。 */
    private static final String DELETE_PLAN_ITEM = "deletePlanItem";
    private final PlanVersionItemMapper versionRows;
    private final DayPlanMapper mapper;
    private final PlanItemMapper planItems;
    private final PlanVersionMapper planVersions;
    private final AuditService audit;
    private final BusinessDayService days;
    private final ScheduleService schedule;
    private final ExecutionService execution;
    private final TaskQueryService taskQuery;
    private final ReviewRoundQueryService reviewRounds;
    private final ReviewInvestmentService reviewInvestments;
    private final ReviewPassLookupService reviewPasses;
    private final Clock clock;
    private final IdentifierGenerator identifiers;

    @Override
    public DayPlanVO dayPlan(LocalDate date, boolean mcp) {
        Instant now = clock.instant();
        DayPlanVO view = readDay(date, mcp, now, false);
        return mcp ? view : view.at(now);
    }

    @Override
    public DayPlanVO readForReview(LocalDate date, boolean mcp, Instant now) {
        return readDay(date, mcp, now, true);
    }

    private DayPlanVO readDay(LocalDate date, boolean mcp, Instant now, boolean review) {
        EffectiveScheduleDayVO effective = review ? null : schedule.effectiveDay(date);
        BusinessDayVO day = effective == null ? days.businessDay(date, now)
            : days.businessDay(date, now, effective.configured());
        if (review && day.relation() == DayRelation.FUTURE) {
            return new DayPlanVO(day, null, List.of(), null, List.of(),
                new ExecutionStatusCountsVO(0, 0, 0, 0, 0, 0), List.of(), List.of(), List.of(), null, null);
        }
        DayPlan plan = mapper.plan(date.toString());
        List<Item> items = plan == null ? List.<Item>of() : currentItems(plan);
        Map<Long, ActivityTagVO> activityTags = lookupTags(items);
        Function<Long, ActivityTagRefVO> tags = references(activityTags);
        Map<Long, PlanTaskFacts> taskFacts = historicalTaskFacts(items);
        Map<ReviewRoundKey, PlanningRoundFacts> planning = planningFacts(items, date);
        List<SchedulingConflictVO> conflicts =
            effective == null ? List.of() : formalConflicts(items, effective, activityTags, taskFacts, planning, day);
        Map<ReviewRoundKey, ReviewRoundVO> reviews = formalReviews(items, planning);
        Map<Long, CarrierPass> carried = mcp ? Map.of() : reviewPasses.planItems(items.stream()
            .filter(item -> item.review() != null).map(Item::planItemId).collect(Collectors.toSet()));
        Map<Long, PlanItemExecutionVO> states = execution.planItemExecutions(items.stream()
            .collect(Collectors.toMap(Item::planItemId, item -> itemTitle(item, taskFacts))), date);
        Set<Long> lockedRanges = mcp || review ? Set.of() : lockedRanges(states.keySet());
        List<DayPlanItemVO> views = items.stream().map(item -> planItem(
            plan,
            item,
            day,
            conflicts,
            tags,
            states.get(item.planItemId()),
            taskFacts,
            reviewView(item, reviews), canEnterReviewPass(item, planning, day), carried.get(item.planItemId()),
            lockedRanges.contains(item.planItemId()), mcp, now, review)).toList();
        EnumMap<ExecutionStatus, Integer> counts = new EnumMap<>(ExecutionStatus.class);
        views.forEach(item -> counts.merge(item.execution().status(), 1, Integer::sum));
        ExecutionStatusCountsVO status = new ExecutionStatusCountsVO(
            counts.getOrDefault(ExecutionStatus.COMPLETED, 0),
            counts.getOrDefault(ExecutionStatus.IN_PROGRESS, 0),
            counts.getOrDefault(ExecutionStatus.INCOMPLETE, 0),
            lifeCount(items),
            counts.getOrDefault(ExecutionStatus.NOT_STARTED, 0),
            views.size());
        List<UnplannedActivityVO> unplannedActivities = review ? execution.unplannedActivitiesForReview(date, mcp)
            : execution.unplannedActivities(date, days.currentDate(now), mcp);
        FormalPlanSummaryVO formalPlan = plan == null ? null : summary(plan, items);
        if (review) {
            return new DayPlanVO(day, formalPlan, views, null, List.of(), status, unplannedActivities, List.of(),
                List.of(), null, null);
        }

        List<DayAction> dayActions = mcp ? List.of() : new ArrayList<>(day.allowedActions());
        List<DayBlockedActionVO> dayBlocked = mcp ? List.of() : day.blockedActions();
        if (!mcp && plan != null && !day.planLayerFrozen() && !dayActions.contains(DayAction.CREATE_PLAN_ITEM)) {
            dayActions.add(DayAction.CREATE_PLAN_ITEM);
            dayBlocked = dayBlocked.stream().filter(action -> action.action() != DayAction.CREATE_PLAN_ITEM).toList();
        }
        if (!mcp && day.relation() != DayRelation.PAST && effective.configured()) {
            dayActions.add(DayAction.ADJUST_SCHEDULE);
        }
        BusinessDayVO responseDay = new BusinessDayVO(dayActions, dayBlocked, day.businessDate(), day.endAt(),
            day.planLayerFrozen(), day.relation(), effective.configured(), day.startAt(), day.zoneId());
        List<ScheduleTrackSegmentVO> track = effective.slots().stream()
            .filter(slot -> slot.activityTag() != null)
            .map(slot -> new ScheduleTrackSegmentVO(slot.activityTag(), slot.fixedOccupied(),
                slot.timeRange(), slot.continuedFrom(), slot.continuesUntil()))
            .toList();
        return new DayPlanVO(responseDay, formalPlan, views, execution.runningTimer().orElse(null),
            track, status,
            unplannedActivities.stream().filter(activity -> activity.scheduleTimeRange() == null).toList(),
            unplannedActivities.stream().filter(activity -> activity.scheduleTimeRange() != null).toList(),
            freeSlots(items, effective),
            mcp ? null : schedule.dayException(date, now), null);
    }

    @Override
    public DayPlanItemVO item(long id) {
        return item(id, false, clock.instant());
    }

    @Override
    public DayPlanItemVO item(long id, boolean mcp, Instant now) {
        return readCurrentItem(id, mcp, now, false);
    }

    @Override
    public DayPlanItemVO itemForMcpReceipt(long id, Instant now) {
        return readCurrentItem(id, true, now, true);
    }

    private DayPlanItemVO readCurrentItem(long id, boolean mcp, Instant now, boolean allowRemoved) {
        PlanItem identity = requireItemIdentity(id);
        DayPlan plan = itemPlan(identity);
        List<Item> items = currentItems(plan);
        Item current = findPlanItem(items, id);
        if (current == null && allowRemoved) {
            return null;
        }
        Item item = requireCurrentItem(current);
        LocalDate date = LocalDate.parse(plan.getBusinessDate());
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        Map<Long, ActivityTagVO> tags = lookupTags(items);
        Map<Long, PlanTaskFacts> taskFacts = historicalTaskFacts(items);
        BusinessDayVO day = days.businessDay(date, now);
        Map<ReviewRoundKey, PlanningRoundFacts> planning = planningFacts(items, date);
        CarrierPass carried = mcp || item.review() == null ? null : reviewPasses.planItems(Set.of(id)).get(id);
        return planItem(
            plan,
            item,
            day,
            formalConflicts(items, effective, tags, taskFacts, planning, day),
            references(tags),
            execution.planItemExecution(item.planItemId(), itemTitle(item, taskFacts), date),
            taskFacts,
            reviewView(item, formalReviews(items, planning)), canEnterReviewPass(item, planning, day), carried,
            identity.isTimeRangeLocked(), mcp, now, false);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<CreateDayPlanReceiptVO> createDayPlan(LocalDate date, String key, CreateDayPlanDTO request) {
        WriteReceipt receipt = createDayPlanReceipt(date, key, request);
        return receipt.write(DayPlanServiceImpl::replayedDayPlanCreation, () -> {
            Instant now = clock.instant();
            if (!date.equals(days.currentDate(now).plusDays(1))) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, DATE_NOT_OPEN, "只能为下一业务日期创建正式计划");
            }
            String businessDate = date.toString();
            if (mapper.plan(businessDate) != null) {
                throw error(HttpStatus.CONFLICT, PLAN_ALREADY_PUBLISHED, "该业务日期已有正式计划");
            }
            Day day = days.fix(date);
            EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
            if (!effective.configured()) {
                throw error(HttpStatus.CONFLICT, SCHEDULE_NOT_CONFIGURED, "请先配置作息");
            }

            List<Item> items = initialPlanItems(request.items(), day, now);
            List<SchedulingConflictVO> conflicts =
                conflicts(items, effective, lookupTags(items), currentPlanTaskFacts(items),
                    planningFacts(items, date), true, true);
            if (!conflicts.isEmpty()) {
                boolean blockedTask =
                    conflicts.stream().anyMatch(conflict -> conflict.type() == SchedulingConflictType.NOT_SCHEDULABLE);
                throw conflicts(HttpStatus.UNPROCESSABLE_CONTENT,
                    blockedTask ? TASK_NOT_SCHEDULABLE : SCHEDULING_CONFLICTS, conflicts);
            }
            long operationId = receipt.operation(now);
            long planId = nextId();
            days.markPublished(date, now);
            mapper.insert(new DayPlan(planId, businessDate, 1, 0L, now.toEpochMilli(), now.toEpochMilli(),
                null, null));
            appendPlanVersion(planId, businessDate, 1, items, operationId, now);
            items.forEach(item -> execution.initialize(item.planItemId(), now));
            return receipt.save(201, PLAN, planId, operationId, now,
                new CreateDayPlanReceiptVO(text(planId), 1, operationId));
        });
    }

    @Override
    public Replay<CreateDayPlanReceiptVO> readCreateDayPlanResult(LocalDate date, String key,
        CreateDayPlanDTO request) {
        return createDayPlanReceipt(date, key, request).replay(DayPlanServiceImpl::replayedDayPlanCreation);
    }

    private WriteReceipt createDayPlanReceipt(LocalDate date, String key, CreateDayPlanDTO request) {
        return new WriteReceipt(audit, key, "createDayPlan", true, request, date);
    }

    private static CreateDayPlanReceiptVO replayedDayPlanCreation(AuditService.ReplayRecord record) {
        return new CreateDayPlanReceiptVO(text(record.resourceId()), 1, record.operationId());
    }

    private List<Item> initialPlanItems(List<CreateDayPlanItemDTO> inputs, Day day, Instant now) {
        Set<ReviewRoundKey> keys = inputs.stream().map(CreateDayPlanItemDTO::review).filter(Objects::nonNull)
            .map(DayPlanServiceImpl::reviewKey).collect(Collectors.toSet());
        Map<ReviewRoundKey, PlanningRoundFacts> reviews = reviewRounds.planningFacts(keys, day.date());
        Set<Long> tagIds = inputs.stream().map(input -> id(input.activityTagId())).collect(Collectors.toSet());
        Map<Long, ActivityTagVO> tags = schedule.tags(tagIds);
        List<Item> items = new ArrayList<>();
        for (CreateDayPlanItemDTO input : inputs) {
            String reason = arrangementReason(input);
            ReviewRoundKey review = reviewKey(input.review());
            Long taskId = planTaskId(input.kind(), input.taskId(), review, reviews);
            ActivityTagVO tag = availableTag(tags.get(id(input.activityTagId())), input.kind());
            Item item = newItem(newIdentity(day.date(), now), tag, input.timeRange(), reason,
                day, input.kind(), taskId, review);
            items.add(withWorkArrangement(item, input.workIntent(), input.confirmedDelayedRest()));
        }
        return items;
    }

    private static String arrangementReason(CreateDayPlanItemDTO input) {
        if (!input.aiReason().isPresent()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "请提供安排理由或 null");
        }
        return input.aiReason().orElse(null);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Receipt<PlanItemChangeReceiptVO> applyPlanItemChange(LocalDate date, String key, PlanItemChangeDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, APPLY_PLAN_ITEM_CHANGE, true, request, date);
        return receipt.write(record -> planItemChangeReceipt(date, record), () -> {
            Instant now = clock.instant();
            DayPlan plan = requireTomorrowPlan(date, now);
            Map<Long, Item> items = byId(currentItems(plan));
            PlannedItemChange change = stagePlanItemChange(plan, date, items, request);
            List<PlannedItemChange> changes = change.applied() ? List.of(change) : List.of();
            AppliedPlanChanges applied = applyFormalItemChanges(plan, date, items, changes, receipt, now);
            return receipt.save(200, ITEM, change.id(), applied.operationId(), now,
                new Receipt<>(applied.operationId(),
                    new PlanItemChangeReceiptVO(text(plan.getId()), text(change.id()), applied.versionNo())));
        }).body();
    }

    @Override
    @Transactional(readOnly = true)
    public Receipt<PlanItemChangeReceiptVO> readPlanItemChangeResult(LocalDate date, String key,
        PlanItemChangeDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, APPLY_PLAN_ITEM_CHANGE, true, request, date);
        Replay<Receipt<PlanItemChangeReceiptVO>> saved = receipt.replay(record -> planItemChangeReceipt(date, record));
        return saved == null ? null : saved.body();
    }

    private Receipt<PlanItemChangeReceiptVO> planItemChangeReceipt(LocalDate date, ReplayRecord record) {
        DayPlan plan = mapper.plan(date.toString());
        PlanVersion version = planVersions.versionForOperation(plan.getId(), record.operationId());
        return new Receipt<>(record.operationId(), new PlanItemChangeReceiptVO(
            text(plan.getId()), text(record.resourceId()), version == null ? null : version.getVersionNo()));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Receipt<DayPlanReplanReceiptVO> applyDayPlanReplan(LocalDate date, String key, DayPlanReplanDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, APPLY_DAY_PLAN_REPLAN, true, request, date);
        return receipt.write(this::dayPlanReplanReceipt, () -> {
            Instant now = clock.instant();
            DayPlan plan = requireTomorrowPlan(date, now);
            Map<Long, Item> items = byId(currentItems(plan));
            List<PlannedItemChange> changes = stageDayPlanReplan(plan, date, items, request.changes());
            AppliedPlanChanges applied = applyFormalItemChanges(plan, date, items, changes, receipt, now);
            List<String> affected = changes.stream().map(PlannedItemChange::id).sorted()
                .map(DayPlanServiceImpl::text).toList();
            return receipt.save(200, PLAN, plan.getId(), applied.operationId(), now,
                new Receipt<>(applied.operationId(),
                    new DayPlanReplanReceiptVO(text(plan.getId()), affected, applied.versionNo())));
        }).body();
    }

    @Override
    @Transactional(readOnly = true)
    public Receipt<DayPlanReplanReceiptVO> readDayPlanReplanResult(LocalDate date, String key,
        DayPlanReplanDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, APPLY_DAY_PLAN_REPLAN, true, request, date);
        Replay<Receipt<DayPlanReplanReceiptVO>> saved = receipt.replay(this::dayPlanReplanReceipt);
        return saved == null ? null : saved.body();
    }

    private List<PlannedItemChange> stageDayPlanReplan(DayPlan plan, LocalDate date, Map<Long, Item> items,
        List<PlanItemChangeDTO> requests) {
        List<PlannedItemChange> changes = new ArrayList<>();
        Set<Long> targets = new HashSet<>();
        for (PlanItemChangeDTO request : requests) {
            PlannedItemChange change = stagePlanItemChange(plan, date, items, request);
            if (!targets.add(change.id())) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "重复变更计划项：" + text(change.id()));
            }
            if (change.applied()) {
                changes.add(change);
            }
        }
        return changes;
    }

    private Receipt<DayPlanReplanReceiptVO> dayPlanReplanReceipt(ReplayRecord record) {
        long planId = record.resourceId();
        long operationId = record.operationId();
        PlanVersion version = planVersions.versionForOperation(planId, operationId);
        if (version == null) {
            return new Receipt<>(operationId, new DayPlanReplanReceiptVO(text(planId), List.of(), null));
        }

        // 用该操作的快照与其前一版重建原回执，避免后续写入改变结果。
        PlanVersion prior = planVersions.version(planId, version.getVersionNo() - 1);
        Map<Long, List<Item>> snapshots = versionItems(Set.of(prior.getId(), version.getId()));
        Map<Long, Item> before = byId(snapshots.getOrDefault(prior.getId(), List.of()));
        Map<Long, Item> after = byId(snapshots.getOrDefault(version.getId(), List.of()));
        List<String> affected = Stream.concat(before.keySet().stream(), after.keySet().stream()).distinct()
            .filter(itemId -> !samePlannedContent(before.get(itemId), after.get(itemId)))
            .sorted().map(DayPlanServiceImpl::text).toList();
        return new Receipt<>(operationId, new DayPlanReplanReceiptVO(text(planId), affected, version.getVersionNo()));
    }

    private DayPlan requireTomorrowPlan(LocalDate date, Instant now) {
        if (!date.equals(days.currentDate(now).plusDays(1))) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, DATE_NOT_OPEN, "只能调整下一业务日期的正式计划");
        }
        return requireWritablePlan(mapper.plan(date.toString()));
    }

    private PlannedItemChange stagePlanItemChange(DayPlan plan, LocalDate date, Map<Long, Item> items,
        PlanItemChangeDTO request) {
        return switch (request) {
            case AddPlanItemChangeDTO add -> {
                CreateDayPlanItemDTO input = add.item();
                Item item = placeItem(date, nextId(), input.kind(), input.activityTagId(),
                    input.taskId(), input.review(), input.timeRange(), arrangementReason(input));
                yield new PlannedItemChange(null,
                    withWorkArrangement(item, input.workIntent(), input.confirmedDelayedRest()));
            }
            case MovePlanItemChangeDTO move -> {
                long itemId = id(move.planItemId());
                Item old = requireCurrentItem(items.get(itemId));
                Item moved = moveItem(old, requireItemIdentity(itemId), move.timeRange(), days.day(date));
                if (!old.equals(moved)) {
                    requireActiveTaskReference(moved);
                    moved = withWorkArrangement(moved, old.workIntent(), move.confirmedDelayedRest());
                }
                yield new PlannedItemChange(old, moved);
            }
            case RemovePlanItemChangeDTO remove -> {
                Item old = requireCurrentItem(items.get(id(remove.planItemId())));
                requireRemovablePlanItem(plan, old, remove.basePlanVersion());
                yield new PlannedItemChange(old, null);
            }
        };
    }

    private AppliedPlanChanges applyFormalItemChanges(DayPlan plan, LocalDate date, Map<Long, Item> items,
        List<PlannedItemChange> changes, WriteReceipt receipt, Instant now) {
        changes.forEach(change -> change.applyTo(items));
        List<Item> finalItems = List.copyOf(items.values());
        validateFormalItemChanges(date, finalItems, changes);
        long operationId = receipt.operation(now);
        if (changes.isEmpty()) {
            return new AppliedPlanChanges(operationId, null);
        }

        changes.forEach(change -> initializeAddedItem(date, change, now));
        advancePlan(plan, finalItems, operationId, now);
        changes.forEach(change -> auditItemTimeRange(plan, change, operationId));
        return new AppliedPlanChanges(operationId, plan.getCurrentVersionNo() + 1);
    }

    /**
     * 正式计划操作及其产生的版本号，无实际改动时没有新版本。
     *
     * @author silas
     * @since 2026-12-03
     */
    private record AppliedPlanChanges(long operationId, Integer versionNo) {
    }

    private void validateFormalItemChanges(LocalDate date, List<Item> finalItems, List<PlannedItemChange> changes) {
        List<Item> placed = changes.stream().map(PlannedItemChange::after).filter(Objects::nonNull).toList();
        if (placed.isEmpty()) {
            return;
        }
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        rejectFixedOverlaps(placed, effective);
        Set<String> affected = placed.stream().map(item -> text(item.planItemId())).collect(Collectors.toSet());
        List<SchedulingConflictVO> violations = conflicts(finalItems, effective, lookupTags(finalItems),
            historicalTaskFacts(finalItems), planningFacts(finalItems, date), true, true).stream()
            .filter(conflict -> conflict.planItemIds().stream().anyMatch(affected::contains))
            .toList();
        if (!violations.isEmpty()) {
            throw conflicts(HttpStatus.UNPROCESSABLE_CONTENT, SCHEDULING_CONFLICTS, violations);
        }
    }

    private void initializeAddedItem(LocalDate date, PlannedItemChange change, Instant now) {
        if (change.before() == null) {
            planItems.insert(new PlanItem(change.id(), date.toString(), now.toEpochMilli(), false));
            execution.initialize(change.id(), now);
        }
    }

    private void auditItemTimeRange(DayPlan plan, PlannedItemChange change, long operationId) {
        if (change.after() != null) {
            TimeRange prior = change.before() == null ? null : range(change.before());
            audit.revision(operationId, ITEM, change.id(), plan.getVersion() + 1, "timeRange", prior,
                range(change.after()));
        }
    }

    /**
     * 单个计划项在正式计划变更前后的状态。
     *
     * @author silas
     * @since 2026-12-03
     */
    private record PlannedItemChange(Item before, Item after) {
        private long id() {
            return after == null ? before.planItemId() : after.planItemId();
        }

        private boolean applied() {
            return !Objects.equals(before, after);
        }

        private void applyTo(Map<Long, Item> items) {
            if (after == null) {
                items.remove(id());
            } else {
                items.put(id(), after);
            }
        }
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DayPlanItemVO> createPlanItem(LocalDate date, String key, CreatePlanItemDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, CREATE_PLAN_ITEM, false, request, date);
        return receipt.write(record -> item(record.resourceId()), () -> {
            DayPlan plan = requireWritablePlan(mapper.plan(date.toString()));
            if (request.basePlanVersion() > plan.getVersion()) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "计划版本不存在");
            }
            Instant now = clock.instant();
            long id = newIdentity(date, now);
            Item item = placeItem(date, id, request.kind(), request.activityTagId(), request.taskId(), request.review(),
                request.timeRange(), null);
            EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
            rejectFixedOverlaps(List.of(item), effective);
            rejectUnmetDependencies(item);
            List<Item> items = new ArrayList<>(currentItems(plan));
            items.add(item);
            rejectOccupiedConfirmedRest(items, effective, item);
            long operationId = receipt.operation(now);
            advancePlan(plan, items, operationId, now);
            audit.revision(operationId, ITEM, id, plan.getVersion() + 1, "timeRange", null, range(item));
            execution.initialize(id, now);
            return receipt.save(201, ITEM, id, operationId, now, item(id));
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DayPlanItemVO> updatePlanItem(long id, String key, UpdatePlanItemDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, UPDATE_PLAN_ITEM, false, request, id);
        return receipt.write(record -> item(record.resourceId()), () -> {
            PlanItem identity = requireItemIdentity(id);
            DayPlan plan = requireWritablePlan(itemPlan(identity));
            List<Item> items = currentItems(plan);
            Item old = requirePlanItem(items, id);
            Day day = days.day(LocalDate.parse(plan.getBusinessDate()));
            Item changed = moveItem(old, identity, request.timeRange(), day);
            boolean applied = !old.equals(changed);
            checkKnownPlanVersion(plan, request.basePlanVersion());
            EffectiveScheduleDayVO effective = schedule.effectiveDay(day.date());
            rejectFixedOverlaps(List.of(changed), effective);
            List<Item> updated = items;
            if (applied) {
                if (changed.kind() == PlanItemKind.REVIEW) {
                    requireActiveTaskReference(changed);
                }
                rejectUnmetDependencies(changed);
                updated = items.stream().map(item -> item.planItemId() == id ? changed : item).toList();
                rejectOccupiedConfirmedRest(updated, effective, changed);
            }
            Instant now = clock.instant();
            long operationId = receipt.operation(now);
            if (applied) {
                advancePlan(plan, updated, operationId, now);
                audit.revision(operationId, ITEM, id, plan.getVersion() + 1, "timeRange", range(old), range(changed));
            }
            receipt.record(200, ITEM, id, operationId, now);
            return new Replay<>(200, item(id), applied);
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<FormalPlanSummaryVO> deletePlanItem(long id, long base, String key) {
        WriteReceipt receipt = new WriteReceipt(audit, key, DELETE_PLAN_ITEM, false, base, id);
        return receipt.write(this::replayedFormalPlan, () -> {
            DayPlan plan = requireWritablePlan(itemPlan(requireItemIdentity(id)));
            List<Item> items = currentItems(plan);
            Item old = requirePlanItem(items, id);
            requireRemovablePlanItem(plan, old, base);
            Instant now = clock.instant();
            long operationId = receipt.operation(now);
            List<Item> remaining = items.stream().filter(item -> item.planItemId() != id).toList();
            advancePlan(plan, remaining, operationId, now);
            return receipt.save(
                200,
                PLAN,
                plan.getId(),
                operationId,
                now,
                summary(mapper.selectById(plan.getId()), remaining));
        });
    }

    private Item placeItem(LocalDate date, long itemId, PlanItemKind kind, String tagId, String taskId,
        ReviewRefDTO reviewRef, TimeRangeDTO range, String reason) {
        ReviewRoundKey review = reviewKey(reviewRef);
        Long task = newItemTask(date, kind, taskId, review);
        if (task != null && !taskQuery.referencesExist(Set.of(task))) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务不存在");
        }
        return newItem(itemId, availableTag(tagId, kind), range, reason, days.day(date), kind, task, review);
    }

    private Item moveItem(Item old, PlanItem identity, TimeRangeDTO requested, Day day) {
        TimeRange range = resolve(requested, day);
        long startAt = millis(range.startAt());
        long endAt = millis(range.endAt());
        if (old.startAt() == startAt && old.endAt() == endAt) {
            return old;
        }
        if (identity.isTimeRangeLocked()) {
            throw error(HttpStatus.CONFLICT, PLAN_ITEM_TIME_RANGE_LOCKED, "已开始执行，原定时段已锁定");
        }
        validateReviewRange(old.kind(), range, day);
        return new Item(old.planItemId(), old.activityTagId(), startAt, endAt,
            old.lifeTitle(), old.aiReason(), old.kind(), old.taskId(), old.review(), old.workIntent(), null, null);
    }

    private void requireActiveTaskReference(Item item) {
        if (item.taskId() != null && !taskQuery.referencesExist(Set.of(item.taskId()))) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务已删除");
        }
    }

    private void requireRemovablePlanItem(DayPlan plan, Item old, long base) {
        long id = old.planItemId();
        checkKnownPlanVersion(plan, base);
        audit.source(ITEM, id, "timeRange", base).ifPresent(change -> {
            throw VersionConflict.failure("提交的字段已被修改", plan.getVersion(), VersionConflict.OperationEnum.DELETE,
                List.of(VersionConflictField.deletion("timeRange", FieldValue.timeRange(range(old)), change)));
        });
        List<ExecutionFact> facts = execution.facts(id);
        boolean carriesReviewPass = old.review() != null && reviewPasses.planItems(Set.of(id)).containsKey(id);
        if (!facts.isEmpty() || carriesReviewPass) {
            String detail = carriesReviewPass ? "请先撤销达标，再删除计划项" : "计划项已有执行事实";
            throw new BusinessException(HttpStatus.CONFLICT, PLAN_ITEM_HAS_EXECUTION_FACTS, detail, problem -> {
                if (!facts.isEmpty()) {
                    problem.setExecutionFacts(facts);
                }
            });
        }
    }

    private FormalPlanSummaryVO replayedFormalPlan(AuditService.ReplayRecord record) {
        return summary(mapper.selectById(record.resourceId()));
    }

    @Override
    public PlanItemWriteResultVO readCreatePlanItemResult(LocalDate date, String key, CreatePlanItemDTO request) {
        return planItemWriteResult(audit.replay(key, CREATE_PLAN_ITEM, false, request, date,
            record -> record.resourceId()));
    }

    @Override
    public PlanItemWriteResultVO readUpdatePlanItemResult(long id, String key, UpdatePlanItemDTO request) {
        return planItemWriteResult(audit.replay(key, UPDATE_PLAN_ITEM, false, request, id,
            record -> record.resourceId()));
    }

    @Override
    public PlanItemWriteResultVO readDeletePlanItemResult(long id, long base, String key) {
        // 删除的原响应资源是正式计划，核实所用的计划项身份来自原请求范围。
        return planItemWriteResult(audit.replay(key, DELETE_PLAN_ITEM, false, base, id, record -> id));
    }

    private static PlanItemWriteResultVO planItemWriteResult(Replay<Long> saved) {
        return saved == null ? null : new PlanItemWriteResultVO(text(saved.body()));
    }

    @Override
    public PlanVersionPageVO planHistory(LocalDate date, String before, int limit) {
        DayPlan plan = mapper.plan(date.toString());
        if (plan == null) {
            return new PlanVersionPageVO(List.of(), null, 0);
        }
        List<PlanVersion> page = planVersions.page(plan.getId(), cursor(before), limit + 1);
        if (page.isEmpty()) {
            return new PlanVersionPageVO(List.of(), null, plan.getCurrentVersionNo());
        }
        PlanVersion currentVersion = planVersions.version(plan.getId(), plan.getCurrentVersionNo());
        Set<Long> versionIds = page.stream().map(PlanVersion::getId).collect(Collectors.toSet());
        versionIds.add(currentVersion.getId());
        Map<Long, List<Item>> snapshots = versionItems(versionIds);
        Map<Long, Item> current = byId(snapshots.getOrDefault(currentVersion.getId(), List.of()));
        List<Item> allItems = snapshots.values().stream().flatMap(List::stream).toList();
        Function<Long, ActivityTagRefVO> tags = references(lookupTags(allItems));
        Map<Long, PlanTaskFacts> taskFacts = historicalTaskFacts(allItems);
        Map<ReviewRoundKey, PlanningRoundFacts> reviews = planningFacts(allItems, date);
        boolean frozen = !clock.instant().isBefore(days.day(date).end());
        ArrayList<PlanVersionVO> history = new ArrayList<>();
        int size = Math.min(page.size(), limit);
        Map<Long, LastChange> sources = audit.sources(page.stream().limit(size)
            .map(PlanVersion::getOperationId).collect(Collectors.toSet()));
        for (int index = 0; index < size; index++) {
            PlanVersion version = page.get(index);
            List<Item> items = snapshots.getOrDefault(version.getId(), List.of());
            int number = version.getVersionNo();
            boolean first = number == 1;
            List<Item> prior = first ? List.<Item>of() : snapshots.getOrDefault(page.get(index + 1).getId(), List.of());
            boolean isCurrent = number == plan.getCurrentVersionNo();
            PlanVersionOrigin origin = PlanVersionOrigin.PLAN_EDIT;
            PlanVersionDraftOriginVO draftOrigin = null;
            if (first) {
                if (plan.getDraftAiGenerated() != null) {
                    draftOrigin = new PlanVersionDraftOriginVO(plan.getDraftAiGenerated(),
                        plan.getDraftWebEditedBeforePublish());
                    origin = PlanVersionOrigin.PUBLISHED_FROM_DRAFT;
                } else {
                    origin = PlanVersionOrigin.CREATED_DIRECTLY;
                }
            }
            List<PlanVersionItemVO> versionItems = items.stream().map(item -> {
                ReviewRefVO review = reviewRef(item, reviews);
                return new PlanVersionItemVO(tags.apply(item.activityTagId()), item.kind(), text(item.planItemId()),
                    range(item), topicTitle(itemTitle(item, taskFacts), review == null ? null : review.topic()),
                    taskRef(item, taskFacts), review, item.aiReason(), item.workIntent(), item.delayedRest());
            }).toList();
            history.add(new PlanVersionVO(sources.get(version.getOperationId()),
                first ? List.of() : planChanges(prior, items, current, taskFacts), draftOrigin, isCurrent,
                isCurrent && frozen,
                items.size(), versionItems,
                origin, number, text(version.getOperationId())));
        }
        String next = page.size() > limit ? cursor(page.get(limit - 1).getVersionNo()) : null;
        return new PlanVersionPageVO(history, next, plan.getCurrentVersionNo());
    }

    private static List<PlanVersionChangeVO> planChanges(List<Item> previous, List<Item> later,
        Map<Long, Item> current, Map<Long, PlanTaskFacts> taskFacts) {
        Map<Long, Item> before = byId(previous);
        Map<Long, Item> after = byId(later);
        Set<Long> ids = new LinkedHashSet<>(before.keySet());
        ids.addAll(after.keySet());
        List<PlanVersionChangeVO> changes = new ArrayList<>();
        for (long id : ids) {
            Item old = before.get(id);
            Item item = after.get(id);
            if (samePlannedContent(old, item)) {
                continue;
            }
            PlanVersionChangeKind kind =
                old == null ? PlanVersionChangeKind.ADDED : item == null ? PlanVersionChangeKind.REMOVED
                    : PlanVersionChangeKind.MOVED;
            Item reference = Objects.requireNonNullElse(item, old);
            changes.add(new PlanVersionChangeVO(
                item == null ? null : range(item), old == null ? null : range(old),
                current.containsKey(id), kind, text(id), itemTitle(reference, taskFacts)));
        }
        return changes;
    }

    private static boolean samePlannedContent(Item before, Item after) {
        if (before == null || after == null) {
            return before == after;
        }
        return before.plannedContent().equals(after.plannedContent());
    }

    private DayPlanItemVO planItem(DayPlan plan, Item item, BusinessDayVO day, List<SchedulingConflictVO> conflicts,
        Function<Long, ActivityTagRefVO> tags, PlanItemExecutionVO state, Map<Long, PlanTaskFacts> taskFacts,
        ReviewRoundVO review, boolean canConfirmReview, CarrierPass carried,
        boolean timeRangeLocked, boolean mcp, Instant now, boolean reviewPage) {
        TaskRefVO task = taskRef(item, taskFacts);
        Optional<ExecutionSegmentVO> running = running(state);
        TimeRange timeRange = range(item);
        PlanItemHintsVO hints = hints(timeRange, state, running, now);
        boolean canStartTimer = !reviewPage && running.isEmpty();
        boolean canMarkInProgress = state.status() != ExecutionStatus.IN_PROGRESS;
        PlanTaskFacts linked = item.taskId() == null ? null : taskFacts.get(item.taskId());
        List<PredecessorVO> executionDependencies = !mcp && item.kind() == PlanItemKind.TASK && linked != null
            && (canStartTimer || canMarkInProgress) ? linked.unmetPredecessors() : List.of();
        PlanItemBlockReason startBlock = linked != null && linked.deleted() ? PlanItemBlockReason.TASK_DELETED
            : executionDependencies.isEmpty() ? null : PlanItemBlockReason.EXECUTION_DEPENDENCY_UNMET;
        ArrayList<PlanItemAction> allowed = new ArrayList<>();
        ArrayList<PlanItemBlockedActionVO> blocked = new ArrayList<>();
        if (!mcp) {
            if (item.kind() == PlanItemKind.LIFE) {
                allowed.add(PlanItemAction.EDIT_NOTE);
            }
            planLayerActions(day, state, linked, carried, timeRangeLocked, allowed, blocked);
            executionActions(day, state.status(), running.isPresent(), startBlock, allowed, blocked);
            if (canMarkInProgress && startBlock != null) {
                blocked.add(new PlanItemBlockedActionVO(PlanItemAction.MARK_IN_PROGRESS, null, startBlock));
            }
            if (canConfirmReview) {
                allowed.add(PlanItemAction.CONFIRM_REVIEW_PASS);
            }
            if (carried == CarrierPass.CAN_UNDO) {
                allowed.add(PlanItemAction.UNDO_REVIEW_PASS);
            } else if (carried == CarrierPass.LATER_PASSED) {
                blocked.add(new PlanItemBlockedActionVO(PlanItemAction.UNDO_REVIEW_PASS, null,
                    PlanItemBlockReason.LATER_ROUND_PASSED));
            }
            if (taskCategory(item)) {
                allowed.add(PlanItemAction.EDIT_NOTE);
                if (day.relation() != DayRelation.FUTURE) {
                    allowed.add(PlanItemAction.EDIT_EXECUTION);
                    allowed.add(PlanItemAction.ADD_QUICK_FEEDBACK);
                }
                if (item.kind() == PlanItemKind.TASK && linked != null && linked.completable()) {
                    allowed.add(PlanItemAction.COMPLETE_WITH_TASK);
                }
            }
        }
        if (reviewPage) {
            allowed.removeIf(DayPlanServiceImpl::hiddenInReview);
            blocked.removeIf(action -> hiddenInReview(action.action()));
        }
        List<SchedulingConflictVO> itemConflicts =
            conflicts.stream().filter(conflict -> conflict.planItemIds().contains(text(item.planItemId()))).toList();
        return new DayPlanItemVO(tags.apply(item.activityTagId()), item.aiReason(), allowed, blocked, state,
            executionDependencies, hints,
            item.kind(), text(item.planItemId()), plan.getVersion(), minutes(item), itemConflicts, timeRange,
            topicTitle(task == null ? item.lifeTitle() : task.name(), review == null ? null : review.topic()),
            task, review, item.workIntent(), item.delayedRest());
    }

    private static Optional<ExecutionSegmentVO> running(PlanItemExecutionVO state) {
        return state.segments().stream()
            .filter(segment -> segment.state() == SegmentState.RUNNING && !segment.voided()).findFirst();
    }

    private static PlanItemHintsVO hints(TimeRange range, PlanItemExecutionVO state,
        Optional<ExecutionSegmentVO> running, Instant now) {
        long elapsedMillis = 1_000L * Objects.requireNonNullElse(state.actualSeconds(), 0);
        if (running.isPresent()) {
            elapsedMillis += Math.max(0, Duration.between(running.get().startedAt().toInstant(), now).toMillis());
        }
        return new PlanItemHintsVO(
            elapsedMillis > (range.endAt().toInstant().toEpochMilli() - range.startAt().toInstant().toEpochMilli()),
            now.toEpochMilli() >= range.startAt().toInstant().toEpochMilli());
    }

    private List<SchedulingConflictVO> formalConflicts(List<Item> items, EffectiveScheduleDayVO effective,
        Map<Long, ActivityTagVO> tags, Map<Long, PlanTaskFacts> tasks, Map<ReviewRoundKey, PlanningRoundFacts> reviews,
        BusinessDayVO day) {
        List<SchedulingConflictVO> warnings = conflicts(items, effective, tags, tasks, reviews, false, false);
        Set<String> completedOrFrozen = items.stream().filter(item -> item.review() != null)
            .filter(item -> day.planLayerFrozen() || passedOnDate(reviews.get(item.review()), day.businessDate()))
            .map(item -> text(item.planItemId())).collect(Collectors.toSet());
        return warnings.stream().filter(warning -> warning.type() != SchedulingConflictType.NOT_SCHEDULABLE
            || !completedOrFrozen.contains(warning.planItemIds().getFirst())).toList();
    }

    private static boolean passedOnDate(PlanningRoundFacts facts, LocalDate date) {
        return facts != null && date.equals(facts.state().passBusinessDate());
    }

    private Map<ReviewRoundKey, ReviewRoundVO> formalReviews(List<Item> items,
        Map<ReviewRoundKey, PlanningRoundFacts> reviews) {
        Map<ReviewRoundKey, List<RoundPlanItemVO>> groups = items.stream().filter(item -> item.review() != null)
            .collect(Collectors.groupingBy(Item::review, Collectors
                .mapping(item -> new RoundPlanItemVO(text(item.planItemId()), range(item)), Collectors.toList())));
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual = reviewInvestments.investments(
            groups.keySet().stream().map(ReviewRoundKey::sequenceId).collect(Collectors.toSet()));
        Map<ReviewRoundKey, ReviewRoundVO> views = HashMap.newHashMap(groups.size());
        groups.forEach((key, group) -> {
            PlanningRoundFacts facts = reviews.get(key);
            if (facts != null && facts.reference() != null) {
                ReviewTaskFacts source = facts.task();
                ReviewRefVO ref = facts.reference();
                views.put(key, new ReviewRoundVO(ref.reviewSequenceId(), ref.round(), ref.dueDate(),
                    source.task().name(), facts.topic(), Objects.requireNonNullElse(facts.scope(), ""),
                    Objects.requireNonNullElse(facts.completionCriteria(), ""), facts.state().passConfirmedAt(),
                    group, actual.getOrDefault(key, List.of())));
            }
        });
        return views;
    }

    private static boolean canEnterReviewPass(Item item, Map<ReviewRoundKey, PlanningRoundFacts> reviews,
        BusinessDayVO day) {
        PlanningRoundFacts facts = item.review() == null ? null : reviews.get(item.review());
        return facts != null && facts.activeCurrent() && day.relation() != DayRelation.FUTURE;
    }

    private static ReviewRoundVO reviewView(Item item, Map<ReviewRoundKey, ReviewRoundVO> reviews) {
        return item.review() == null ? null : reviews.get(item.review());
    }

    private static boolean hiddenInReview(PlanItemAction action) {
        return action == PlanItemAction.START_TIMER || action == PlanItemAction.EDIT_TIME_RANGE
            || action == PlanItemAction.DELETE;
    }

    private static void planLayerActions(BusinessDayVO day, PlanItemExecutionVO state, PlanTaskFacts linked,
        CarrierPass carried, boolean timeRangeLocked, List<PlanItemAction> allowed,
        List<PlanItemBlockedActionVO> blocked) {
        if (day.planLayerFrozen()) {
            blocked.add(new PlanItemBlockedActionVO(PlanItemAction.EDIT_TIME_RANGE, null,
                PlanItemBlockReason.PLAN_LAYER_FROZEN));
            blocked.add(
                new PlanItemBlockedActionVO(PlanItemAction.DELETE, null, PlanItemBlockReason.PLAN_LAYER_FROZEN));
        } else {
            if (timeRangeLocked) {
                blocked.add(new PlanItemBlockedActionVO(PlanItemAction.EDIT_TIME_RANGE, null,
                    PlanItemBlockReason.PLAN_ITEM_TIME_RANGE_LOCKED));
            } else if (linked != null && linked.deleted()) {
                blocked.add(new PlanItemBlockedActionVO(PlanItemAction.EDIT_TIME_RANGE, null,
                    PlanItemBlockReason.TASK_DELETED));
            } else {
                allowed.add(PlanItemAction.EDIT_TIME_RANGE);
            }
            List<ExecutionFact> facts = executionFacts(state);
            if (facts.isEmpty() && carried == null) {
                allowed.add(PlanItemAction.DELETE);
            } else {
                blocked.add(new PlanItemBlockedActionVO(PlanItemAction.DELETE, facts.isEmpty() ? null : facts,
                    PlanItemBlockReason.HAS_EXECUTION_FACTS));
            }
        }
    }

    private static void executionActions(BusinessDayVO day, ExecutionStatus status, boolean running,
        PlanItemBlockReason startBlock, List<PlanItemAction> allowed, List<PlanItemBlockedActionVO> blocked) {
        if (day.relation() == DayRelation.FUTURE) {
            blocked.add(new PlanItemBlockedActionVO(PlanItemAction.ADD_SEGMENT, null,
                PlanItemBlockReason.FUTURE_DATE_NOTE_ONLY));
        } else {
            allowed.add(PlanItemAction.ADD_SEGMENT);
        }
        allowed.add(PlanItemAction.CHANGE_STATUS);
        if (running) {
            allowed.add(PlanItemAction.STOP_TIMER);
        } else if (startBlock != null) {
            blocked.add(new PlanItemBlockedActionVO(PlanItemAction.START_TIMER, null, startBlock));
        } else if (status == ExecutionStatus.COMPLETED || status == ExecutionStatus.INCOMPLETE) {
            blocked.add(new PlanItemBlockedActionVO(PlanItemAction.START_TIMER, null,
                PlanItemBlockReason.EXECUTION_NOT_RESUMED));
        } else {
            allowed.add(PlanItemAction.START_TIMER);
        }
    }

    private static List<ExecutionFact> executionFacts(PlanItemExecutionVO state) {
        ArrayList<ExecutionFact> facts = new ArrayList<>();
        if (state.status() != ExecutionStatus.NOT_STARTED) {
            facts.add(ExecutionFact.STATUS);
        }
        if (state.segments().stream().anyMatch(segment -> !segment.voided())) {
            facts.add(ExecutionFact.SEGMENT);
        }
        if (state.note() != null && !state.note().voided()) {
            facts.add(ExecutionFact.NOTE);
        }
        if (state.quickFeedback().stream().anyMatch(row -> !row.voided())) {
            facts.add(ExecutionFact.QUICK_FEEDBACK);
        }
        if (state.estimatedProgress() != null) {
            facts.add(ExecutionFact.ESTIMATED_PROGRESS);
        }
        if (state.executionPosition() != null) {
            facts.add(ExecutionFact.EXECUTION_POSITION);
        }
        if (state.issue() != null) {
            facts.add(ExecutionFact.ISSUE);
        }
        if (state.disposition() != null) {
            facts.add(ExecutionFact.DISPOSITION);
        }
        return facts;
    }

    private static Map<Long, List<Item>> groupSnapshots(List<ItemSnapshot> rows) {
        return rows.stream()
            .collect(Collectors.groupingBy(ItemSnapshot::versionId,
                Collectors.mapping(ItemSnapshot::item, Collectors.toList())));
    }

    private static void checkKnownPlanVersion(DayPlan plan, Long base) {
        if (base != null && base > plan.getVersion()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "计划版本不存在");
        }
    }

    private List<SchedulingConflictVO> conflicts(List<Item> items, EffectiveScheduleDayVO scheduleDay,
        Map<Long, ActivityTagVO> tags, Map<Long, PlanTaskFacts> taskFacts,
        Map<ReviewRoundKey, PlanningRoundFacts> reviews, boolean automatic, boolean strictCapacity) {
        ArrayList<SchedulingConflictVO> result = new ArrayList<>();
        ArrayList<Item> active = new ArrayList<>();
        ArrayList<Item> unconfiguredTasks = new ArrayList<>();
        List<Item> sorted = items.stream().sorted(Comparator.comparingLong(Item::startAt)).toList();
        for (Item item : sorted) {
            if (item.kind() == PlanItemKind.TASK) {
                validateTaskScheduling(item, taskFacts.get(item.taskId()), result);
            } else if (item.review() != null) {
                validateReviewScheduling(item, reviews.get(item.review()), result);
            }
            active.removeIf(previous -> previous.endAt() <= item.startAt());
            for (Item previous : active) {
                result.add(new SchedulingConflictVO(at(item.startAt()), null, null,
                    List.of(text(previous.planItemId()), text(item.planItemId())),
                    SchedulingConflictType.TIME_OVERLAP));
            }
            active.add(item);
            List<EffectiveSlotVO> slots = scheduleSlotsUntil(scheduleDay, item.endAt());
            List<SchedulingConflictVO> fixedConflicts = fixedOverlaps(item, slots);
            if (!fixedConflicts.isEmpty()) {
                result.addAll(fixedConflicts);
                continue;
            }
            ActivityTagVO tag = tags.get(item.activityTagId());
            boolean task = taskCategory(item);
            if (task && !scheduleDay.configured()) {
                unconfiguredTasks.add(item);
                continue;
            }
            boolean tagEligible = tag != null && tag.disabledAt() == null && (task || tag.includeInPlan());
            long endOfDay = millis(scheduleDay.endAt());
            boolean crossesDay = item.kind() == PlanItemKind.TASK && item.endAt() > endOfDay;
            String tagId = text(item.activityTagId());
            // 单独核对跨日部分，开始日允许提示的生活时段不能掩盖次日容量不足。
            if (crossesDay && !fitsSchedule(slots, tagId, endOfDay, item.endAt(), automatic)) {
                result.add(capacityConflict(item, slots, tagEligible, scheduleDay.configured()));
                continue;
            }
            long firstDayEnd = crossesDay ? endOfDay : item.endAt();
            boolean requiresAssignedSlot = strictCapacity || (crossesDay && automatic);
            if (tagEligible && fitsSchedule(scheduleDay.slots(), tagId, item.startAt(), firstDayEnd,
                requiresAssignedSlot)) {
                continue;
            }
            EffectiveSlotVO conflictingSlot = scheduleDay.slots().stream()
                .filter(slot -> slot.activityTag() != null
                    && slot.activityTag().category() == ActivityTagCategory.LIFE
                    && !slot.activityTag().activityTagId().equals(text(item.activityTagId())))
                .filter(slot -> overlaps(item, slot))
                .findFirst().orElse(null);
            if (conflictingSlot != null) {
                result.add(occupationConflict(item, conflictingSlot, SchedulingConflictType.SLEEP_OR_FREE_TIME));
            } else {
                result.add(capacityConflict(item, slots, tagEligible, scheduleDay.configured()));
            }
        }
        if (!unconfiguredTasks.isEmpty()) {
            int totalMinutes = unconfiguredTasks.stream().mapToInt(DayPlanServiceImpl::minutes).sum();
            List<String> ids = unconfiguredTasks.stream().map(item -> text(item.planItemId())).toList();
            result.add(new SchedulingConflictVO(at(unconfiguredTasks.getFirst().startAt()),
                new CapacityConflictDetailVO(null, true, totalMinutes), null, ids,
                SchedulingConflictType.CAPACITY_EXCEEDED));
        }
        result.addAll(breakConflicts(sorted, scheduleDay, tags, automatic));
        result.addAll(delayedRestConflicts(sorted, scheduleDay, tags));
        return result;
    }

    private static List<FreeSlotVO> freeSlots(List<Item> items, EffectiveScheduleDayVO effective) {
        List<Item> occupied = items.stream().sorted(Comparator.comparingLong(Item::startAt)).toList();
        List<FreeSlotVO> free = new ArrayList<>();
        for (EffectiveSlotVO slot : effective.slots()) {
            ActivityTagRefVO tag = slot.activityTag();
            boolean lifeSlot = tag != null && tag.category() != ActivityTagCategory.TASK;
            if (slot.fixedOccupied() || lifeSlot) {
                continue;
            }
            long cursor = millis(slot.timeRange().startAt());
            long end = millis(slot.timeRange().endAt());
            for (Item item : occupied) {
                if (item.startAt() >= end) {
                    break;
                }
                long occupiedEnd = item.delayedRest() == null ? item.endAt() : delayedRestEnd(item);
                if (occupiedEnd > cursor) {
                    if (cursor < item.startAt()) {
                        free.add(new FreeSlotVO(at(cursor), at(item.startAt()), tag));
                    }
                    cursor = occupiedEnd;
                }
            }
            if (cursor < end) {
                free.add(new FreeSlotVO(at(cursor), at(end), tag));
            }
        }
        return free;
    }

    private static boolean fitsSchedule(List<EffectiveSlotVO> slots, String tagId, long cursor, long endAt,
        boolean requiresAssignedSlot) {
        return matchingScheduleEnd(slots, tagId, cursor, endAt, requiresAssignedSlot) == endAt;
    }

    private static long matchingScheduleEnd(List<EffectiveSlotVO> slots, String tagId, long cursor, long endAt,
        boolean requiresAssignedSlot) {
        for (EffectiveSlotVO slot : slots) {
            long start = millis(slot.timeRange().startAt());
            long end = millis(slot.timeRange().endAt());
            if (end <= cursor) {
                continue;
            }
            boolean matches = slot.activityTag() == null ? !requiresAssignedSlot
                : tagId.equals(slot.activityTag().activityTagId());
            if (start > cursor || !matches) {
                break;
            }
            cursor = end;
            if (cursor >= endAt) {
                return endAt;
            }
        }
        return cursor;
    }

    private static boolean overlaps(Item item, EffectiveSlotVO slot) {
        return item.startAt() < millis(slot.timeRange().endAt()) && item.endAt() > millis(slot.timeRange().startAt());
    }

    /** 跨日计划项与休息按实际时刻核对两侧的有效作息。 */
    private List<EffectiveSlotVO> scheduleSlotsUntil(EffectiveScheduleDayVO day, long endAt) {
        if (endAt <= millis(day.endAt())) {
            return day.slots();
        }
        List<EffectiveSlotVO> slots = new ArrayList<>(day.slots());
        do {
            day = schedule.effectiveDay(day.businessDate().plusDays(1));
            slots.addAll(day.slots());
        } while (endAt > millis(day.endAt()));
        return slots;
    }

    private static List<SchedulingConflictVO> fixedOverlaps(Item item, List<EffectiveSlotVO> slots) {
        return slots.stream().filter(EffectiveSlotVO::fixedOccupied).filter(slot -> overlaps(item, slot))
            .map(slot -> occupationConflict(item, slot, SchedulingConflictType.FIXED_OCCUPATION)).toList();
    }

    private void rejectFixedOverlaps(List<Item> items, EffectiveScheduleDayVO effective) {
        List<SchedulingConflictVO> conflicts =
            items.stream().flatMap(item -> fixedOverlaps(item, scheduleSlotsUntil(effective, item.endAt())).stream())
                .toList();
        if (!conflicts.isEmpty()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, FIXED_OCCUPATION_OVERLAP,
                "计划项与固定占用时段重叠，请调整时间", problem -> problem.setSchedulingConflicts(conflicts));
        }
    }

    private static SchedulingConflictVO occupationConflict(Item item, EffectiveSlotVO slot,
        SchedulingConflictType type) {
        OccupationConflictDetailVO occupation =
            new OccupationConflictDetailVO(slot.activityTag(), slot.timeRange());
        return new SchedulingConflictVO(at(item.startAt()), null, occupation, List.of(text(item.planItemId())), type);
    }

    private static SchedulingConflictVO capacityConflict(Item item, List<EffectiveSlotVO> slots, boolean tagEligible,
        boolean configured) {
        long availableEnd = tagEligible
            ? matchingScheduleEnd(slots, text(item.activityTagId()), item.startAt(), item.endAt(), true)
            : item.startAt();
        int availableMinutes = Math.toIntExact((availableEnd - item.startAt()) / 60_000);
        CapacityConflictDetailVO capacity =
            new CapacityConflictDetailVO(configured ? availableMinutes : null, !configured, minutes(item));
        return new SchedulingConflictVO(at(item.startAt()), capacity, null, List.of(text(item.planItemId())),
            SchedulingConflictType.CAPACITY_EXCEEDED);
    }

    private List<SchedulingConflictVO> breakConflicts(List<Item> sorted, EffectiveScheduleDayVO day,
        Map<Long, ActivityTagVO> tags, boolean automatic) {
        List<Item> taskItems = sorted.stream().filter(DayPlanServiceImpl::taskCategory).toList();
        if (taskItems.isEmpty()) {
            return List.of();
        }
        ScheduleSettingsVO settings = schedule.focusSettings();
        int required = settings.restMinutes();
        long restMillis = Duration.ofMinutes(required).toMillis();
        long focusMillis = Duration.ofMinutes(settings.focusMinutes()).toMillis();
        List<SchedulingConflictVO> conflicts = new ArrayList<>();
        Item previous = null;
        long usedMillis = 0;
        List<String> cycle = new ArrayList<>();
        for (Item item : taskItems) {
            String itemId = text(item.planItemId());
            long workMillis = item.endAt() - item.startAt();
            boolean requiresFocusLimit =
                automatic || settings.requireOnTimeRest() || required > 0 && item.workIntent() != null;
            if (requiresFocusLimit && workMillis > focusMillis && item.delayedRest() == null) {
                conflicts
                    .add(breakConflict(item.startAt(), List.of(itemId), 0, required, settings.focusMinutes(), false));
            }
            if (previous != null && item.startAt() >= previous.endAt()) {
                long gapStart = previous.endAt();
                boolean dueImmediately = settings.requireOnTimeRest() && usedMillis == focusMillis;
                long gapEnd = dueImmediately ? Math.min(item.startAt(), gapStart + restMillis) : item.startAt();
                long available = availableRestMillis(gapStart, gapEnd, sorted, day, tags, required);
                if (available >= restMillis) {
                    cycle.clear();
                    usedMillis = 0;
                } else if (usedMillis + workMillis > focusMillis) {
                    List<String> affected = new ArrayList<>(cycle);
                    affected.add(itemId);
                    restBlockingItems(sorted, gapStart, gapEnd, tags)
                        .map(blocker -> text(blocker.planItemId())).forEach(affected::add);
                    conflicts
                        .add(breakConflict(item.startAt(), List.copyOf(affected), available, required, null, false));
                    cycle.clear();
                    usedMillis = 0;
                }
            }
            cycle.add(itemId);
            usedMillis += workMillis;
            if (previous == null || item.endAt() > previous.endAt()) {
                previous = item;
            }
        }
        if (automatic && usedMillis == focusMillis && restMillis > 0) {
            long start = previous.endAt();
            long available = availableRestMillis(start, start + restMillis, sorted, day, tags, required);
            if (available < restMillis) {
                restBlockingItems(sorted, start, start + restMillis, tags)
                    .map(blocker -> text(blocker.planItemId())).forEach(cycle::add);
                conflicts.add(breakConflict(start, List.copyOf(cycle), available, required, null, false));
            }
        }
        return conflicts;
    }

    private long availableRestMillis(long from, long to, List<Item> items, EffectiveScheduleDayVO day,
        Map<Long, ActivityTagVO> tags, int required) {
        if (from == to || required == 0) {
            return 0;
        }
        Stream<TimeRange> fixed = scheduleSlotsUntil(day, to).stream()
            .filter(DayPlanServiceImpl::blocksRest).map(EffectiveSlotVO::timeRange);
        Stream<TimeRange> planned = restBlockingItems(items, from, to, tags).map(DayPlanServiceImpl::range);
        List<TimeRange> occupied = Stream.concat(fixed, planned)
            .filter(range -> millis(range.startAt()) < to && millis(range.endAt()) > from)
            .sorted(Comparator.comparing(TimeRange::startAt)).toList();
        long longest = 0;
        long availableStart = from;
        for (TimeRange range : occupied) {
            longest = Math.max(longest, millis(range.startAt()) - availableStart);
            availableStart = Math.max(availableStart, millis(range.endAt()));
        }
        return Math.max(longest, to - availableStart);
    }

    private static Stream<Item> restBlockingItems(List<Item> items, long from, long to, Map<Long, ActivityTagVO> tags) {
        return items.stream().filter(item -> item.startAt() < to && item.endAt() > from)
            .filter(item -> !isRest(tags.get(item.activityTagId())));
    }

    private static boolean blocksRest(EffectiveSlotVO slot) {
        return slot.fixedOccupied() && (slot.activityTag() == null || !"REST".equals(slot.activityTag().builtinCode()));
    }

    private static boolean isRest(ActivityTagVO tag) {
        return tag != null && "REST".equals(tag.builtinCode());
    }

    private Item withWorkArrangement(Item item, PlanWorkIntent intent, DelayedRestDTO confirmed) {
        boolean hasWorkArrangement = intent != null || confirmed != null;
        if (!taskCategory(item) && hasWorkArrangement) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "只有任务或复习计划项可设置工作安排");
        }
        if (confirmed == null) {
            return item.withWorkArrangement(intent, null);
        }
        ScheduleSettingsVO settings = schedule.focusSettings();
        int delayedMinutes = minutes(item) - settings.focusMinutes();
        boolean matchesSettings = confirmed.delayMinutes() == delayedMinutes
            && confirmed.restMinutes().equals(settings.restMinutes());
        if (settings.requireOnTimeRest() || !matchesSettings) {
            SchedulingConflictVO conflict = breakConflict(item.startAt(), List.of(text(item.planItemId())), 0,
                settings.restMinutes(), settings.focusMinutes(), false);
            throw conflicts(HttpStatus.UNPROCESSABLE_CONTENT, SCHEDULING_CONFLICTS, List.of(conflict));
        }
        return item.withWorkArrangement(intent, new DelayedRestVO(confirmed.delayMinutes(), confirmed.restMinutes()));
    }

    private void rejectOccupiedConfirmedRest(List<Item> items, EffectiveScheduleDayVO day, Item changed) {
        if (items.stream().noneMatch(item -> item.delayedRest() != null)) {
            return;
        }
        String itemId = text(changed.planItemId());
        List<SchedulingConflictVO> violations = delayedRestConflicts(items, day, lookupTags(items)).stream()
            .filter(conflict -> conflict.planItemIds().contains(itemId)).toList();
        if (!violations.isEmpty()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, SCHEDULING_CONFLICTS,
                "该时段已为确认的休息保留，请调整时间", problem -> problem.setSchedulingConflicts(violations));
        }
    }

    private List<SchedulingConflictVO> delayedRestConflicts(List<Item> sorted, EffectiveScheduleDayVO day,
        Map<Long, ActivityTagVO> tags) {
        List<SchedulingConflictVO> result = new ArrayList<>();
        for (Item item : sorted) {
            if (item.delayedRest() == null) {
                continue;
            }
            long restStart = item.endAt();
            long restEnd = delayedRestEnd(item);
            long availableEnd = restEnd;
            for (EffectiveSlotVO slot : scheduleSlotsUntil(day, restEnd)) {
                if (blocksRest(slot) && millis(slot.timeRange().endAt()) > restStart) {
                    availableEnd = Math.min(availableEnd, millis(slot.timeRange().startAt()));
                }
            }
            List<String> affected = new ArrayList<>();
            affected.add(text(item.planItemId()));
            List<Item> occupied = restBlockingItems(sorted, restStart, restEnd, tags).toList();
            for (Item other : occupied) {
                affected.add(text(other.planItemId()));
                availableEnd = Math.min(availableEnd, other.startAt());
            }
            if (availableEnd < restEnd) {
                result.add(breakConflict(restStart, List.copyOf(affected), Math.max(0, availableEnd - restStart),
                    item.delayedRest().restMinutes(), null, true));
            }
        }
        return result;
    }

    private static long delayedRestEnd(Item item) {
        return item.endAt() + Duration.ofMinutes(item.delayedRest().restMinutes()).toMillis();
    }

    private static SchedulingConflictVO breakConflict(long anchor, List<String> items, long availableMillis,
        int required, Integer focusLimit, boolean unavailable) {
        MissingBreakConflictDetailVO detail = new MissingBreakConflictDetailVO(
            Duration.ofMillis(availableMillis).toMinutes(), required, focusLimit, unavailable);
        return new SchedulingConflictVO(at(anchor), null, null, items, SchedulingConflictType.MISSING_BREAK,
            null, null, detail);
    }

    private static boolean taskCategory(Item item) {
        return item.kind() != PlanItemKind.LIFE;
    }

    private static void validateReviewScheduling(Item item, PlanningRoundFacts facts,
        List<SchedulingConflictVO> conflicts) {
        List<NotSchedulableReason> reasons = facts == null || !facts.currentAndDue()
            ? List.of(NotSchedulableReason.REVIEW_NOT_SCHEDULABLE) : facts.schedulability().reasons();
        for (NotSchedulableReason reason : reasons) {
            conflicts.add(new SchedulingConflictVO(at(item.startAt()), null, null, List.of(text(item.planItemId())),
                SchedulingConflictType.NOT_SCHEDULABLE,
                null, new NotSchedulableConflictDetailVO(text(item.taskId()), reason, null), null));
        }
    }

    private Map<ReviewRoundKey, PlanningRoundFacts> planningFacts(Collection<Item> items, LocalDate date) {
        Set<ReviewRoundKey> keys =
            items.stream().map(Item::review).filter(Objects::nonNull).collect(Collectors.toSet());
        return reviewRounds.planningFacts(keys, date);
    }

    private static ReviewRefVO reviewRef(Item item, Map<ReviewRoundKey, PlanningRoundFacts> reviews) {
        PlanningRoundFacts facts = item.review() == null ? null : reviews.get(item.review());
        ReviewRefVO current = facts == null ? null : facts.reference();
        if (item.reviewDueDate() == null) {
            return current;
        }
        return new ReviewRefVO(text(item.review().sequenceId()), item.review().round(), item.reviewDueDate(),
            facts == null ? null : facts.topic());
    }

    private static void validateTaskScheduling(Item item, PlanTaskFacts facts, List<SchedulingConflictVO> conflicts) {
        List<String> itemIds = List.of(text(item.planItemId()));
        OffsetDateTime start = at(item.startAt());
        for (NotSchedulableReason reason : facts.schedulability().reasons()) {
            boolean ownStatus =
                reason == NotSchedulableReason.TASK_PAUSED || reason == NotSchedulableReason.TASK_CANCELLED
                    || reason == NotSchedulableReason.TASK_COMPLETED;
            conflicts.add(new SchedulingConflictVO(start, null, null, itemIds, SchedulingConflictType.NOT_SCHEDULABLE,
                null, new NotSchedulableConflictDetailVO(text(item.taskId()), reason,
                    ownStatus ? facts.statusChangedAt() : null),
                null));
        }
        conflicts.addAll(dependencyConflicts(item, facts));
    }

    private void rejectUnmetDependencies(Item item) {
        if (item.kind() != PlanItemKind.TASK) {
            return;
        }
        PlanTaskFacts facts = taskQuery.planFacts(Set.of(item.taskId())).get(item.taskId());
        if (facts == null) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务不存在");
        }
        List<SchedulingConflictVO> unmet = dependencyConflicts(item, facts);
        if (!unmet.isEmpty()) {
            throw conflicts(HttpStatus.UNPROCESSABLE_CONTENT, SCHEDULING_CONFLICTS, unmet);
        }
    }

    private static List<SchedulingConflictVO> dependencyConflicts(Item item, PlanTaskFacts facts) {
        List<String> itemIds = List.of(text(item.planItemId()));
        OffsetDateTime start = at(item.startAt());
        return facts.unmetPredecessors().stream()
            .map(predecessor -> new SchedulingConflictVO(start, null, null, itemIds,
                SchedulingConflictType.DEPENDENCY_UNMET,
                new DependencyConflictDetailVO(predecessor.task().id(), predecessor.task().name(),
                    predecessor.cancelled()),
                null, null))
            .toList();
    }

    private Map<Long, PlanTaskFacts> historicalTaskFacts(List<Item> items) {
        return taskQuery.historicalPlanFacts(
            items.stream().map(Item::taskId).filter(Objects::nonNull).collect(Collectors.toSet()));
    }

    private Map<Long, PlanTaskFacts> currentPlanTaskFacts(List<Item> items) {
        Set<Long> ids = items.stream().map(Item::taskId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, PlanTaskFacts> facts = taskQuery.planFacts(ids);
        if (facts.size() != ids.size()) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务不存在");
        }
        return facts;
    }

    private static TaskRefVO taskRef(Item item, Map<Long, PlanTaskFacts> taskFacts) {
        if (item.taskId() == null) {
            return null;
        }
        PlanTaskFacts task = taskFacts.get(item.taskId());
        return new TaskRefVO(text(item.taskId()), task.name(), task.goalPath());
    }

    private static String topicTitle(String title, String topic) {
        return topic == null ? title : title + " · " + topic;
    }

    private static String itemTitle(Item item, Map<Long, PlanTaskFacts> taskFacts) {
        return item.taskId() == null ? item.lifeTitle() : taskFacts.get(item.taskId()).name();
    }

    private static BusinessException conflicts(HttpStatus status, ProblemCode code,
        List<SchedulingConflictVO> conflicts) {
        return new BusinessException(status, code, "安排仍有排程冲突", problem -> problem.setSchedulingConflicts(conflicts));
    }

    private static ReviewRoundKey reviewKey(ReviewRefDTO review) {
        return review == null ? null : new ReviewRoundKey(id(review.reviewSequenceId()), review.round());
    }

    private static Long planTaskId(PlanItemKind kind, String task, ReviewRoundKey key,
        Map<ReviewRoundKey, PlanningRoundFacts> reviews) {
        if (kind == PlanItemKind.TASK && task != null && key == null) {
            return id(task);
        }
        if (kind == PlanItemKind.LIFE && task == null && key == null) {
            return null;
        }
        if (kind != PlanItemKind.REVIEW || key == null) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "计划项类型与关联内容不匹配");
        }
        PlanningRoundFacts facts = reviews.get(key);
        if (facts == null || !facts.currentAndDue()) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "所选轮次不是已到期的当前轮次");
        }
        if (task != null && facts.taskId() != id(task)) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "复习序列不属于关联任务");
        }
        return facts.taskId();
    }

    private static void validateReviewRange(PlanItemKind kind, TimeRange range, Day day) {
        if (kind == PlanItemKind.REVIEW && range.endAt().toInstant().isAfter(day.end())) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "同一复习轮次的时段不能跨越业务日");
        }
    }

    private Long newItemTask(LocalDate date, PlanItemKind kind, String task, ReviewRoundKey review) {
        return planTaskId(kind, task, review,
            review == null ? Map.of() : reviewRounds.planningFacts(Set.of(review), date));
    }

    private Item newItem(long id, ActivityTagVO tag, TimeRangeDTO input, String aiReason, Day day,
        PlanItemKind kind, Long taskId, ReviewRoundKey review) {
        TimeRange range = resolve(input, day);
        validateReviewRange(kind, range, day);
        return new Item(
            id,
            id(tag.activityTagId()),
            millis(range.startAt()),
            millis(range.endAt()),
            kind == PlanItemKind.LIFE ? tag.name() : null,
            aiReason,
            kind,
            taskId,
            review,
            null,
            null,
            null);
    }

    private ActivityTagVO availableTag(String id, PlanItemKind kind) {
        try {
            return availableTag(schedule.tag(id), kind);
        } catch (BusinessException problem) {
            if (problem.problem().getCode() == NOT_FOUND) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, ACTIVITY_TAG_UNAVAILABLE, tagUnavailable(kind));
            }
            throw problem;
        }
    }

    private static ActivityTagVO availableTag(ActivityTagVO tag, PlanItemKind kind) {
        ActivityTagCategory category = kind == PlanItemKind.LIFE ? ActivityTagCategory.LIFE : ActivityTagCategory.TASK;
        boolean eligible = tag != null && tag.category() == category && tag.disabledAt() == null;
        boolean excludedLife = eligible && kind == PlanItemKind.LIFE && !tag.includeInPlan();
        if (!eligible || excludedLife) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, ACTIVITY_TAG_UNAVAILABLE, tagUnavailable(kind));
        }
        return tag;
    }

    private static String tagUnavailable(PlanItemKind kind) {
        return kind == PlanItemKind.LIFE ? "活动标签不可用于生活计划" : "活动标签不可用于任务计划";
    }

    /**
     * 计划项按开始时刻归入业务日，结束时刻可以跨越日界。
     */
    private TimeRange resolve(TimeRangeDTO input, Day day) {
        LocalDateTimeDTO startTime = input.start();
        LocalDateTimeDTO endTime = input.end();
        Instant start = days.resolve(startTime.local(), startTime.offsetMinutes().orElse(null), day.zone());
        Instant end = days.resolve(endTime.local(), endTime.offsetMinutes().orElse(null), day.zone());
        if (!start.isBefore(end) || java.time.Duration.between(start, end).toMinutes() > Integer.MAX_VALUE) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, INVALID_LOCAL_TIME, "计划时段的起止范围无效");
        }
        if (start.isBefore(day.start()) || !start.isBefore(day.end())) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, START_OUTSIDE_BUSINESS_DATE, "开始时刻不在该业务日内");
        }
        return new TimeRange(start.atOffset(ZoneOffset.UTC), end.atOffset(ZoneOffset.UTC));
    }

    private Map<Long, ActivityTagVO> lookupTags(java.util.Collection<Item> items) {
        return schedule.tags(items.stream().map(Item::activityTagId).collect(Collectors.toSet()));
    }

    private static Function<Long, ActivityTagRefVO> references(Map<Long, ActivityTagVO> tags) {
        return id -> {
            ActivityTagVO tag = tags.get(id);
            ColorKey color = tag.colorKey();
            return new ActivityTagRefVO(tag.activityTagId(), tag.name(),
                tag.category(),
                tag.builtinCode(), color == null ? null : color.wireValue());
        };
    }

    private Map<Long, List<Item>> versionItems(Set<Long> versions) {
        return versions.isEmpty() ? Map.of() : groupSnapshots(mapper.versionSnapshots(versions));
    }

    private static void writeSnapshot(BasePlanItemSnapshot row, String date, Item item) {
        row.setBusinessDate(date);
        row.setKind(item.kind().name());
        row.setTaskId(item.taskId());
        if (item.review() != null) {
            row.setReviewSequenceId(item.review().sequenceId());
            row.setReviewRound(item.review().round());
        }
        row.setPlanItemId(item.planItemId());
        row.setActivityTagId(item.activityTagId());
        row.setStartAt(item.startAt());
        row.setEndAt(item.endAt());
        row.setLifeTitle(item.lifeTitle());
    }

    private List<Item> currentItems(DayPlan plan) {
        long version = planVersions.version(plan.getId(), plan.getCurrentVersionNo()).getId();
        return versionItems(Set.of(version)).getOrDefault(version, List.of());
    }

    private Set<Long> lockedRanges(Set<Long> ids) {
        if (ids.isEmpty()) {
            return Set.of();
        }
        return planItems.selectList(Wrappers.<PlanItem>query()
            .select("id").in("id", ids).eq("time_range_locked", true)).stream()
            .map(PlanItem::getId).collect(Collectors.toSet());
    }

    private PlanItem requireItemIdentity(long id) {
        PlanItem stored = planItems.selectById(id);
        if (stored == null) {
            throw notFound();
        }
        return stored;
    }

    private DayPlan itemPlan(PlanItem identity) {
        DayPlan plan = mapper.plan(identity.getBusinessDate());
        if (plan == null) {
            throw error(HttpStatus.CONFLICT, PLAN_ITEM_NOT_IN_CURRENT_PLAN, "计划项不在当前正式计划");
        }
        return plan;
    }

    private DayPlan requireWritablePlan(DayPlan plan) {
        if (plan == null) {
            throw error(HttpStatus.CONFLICT, NO_FORMAL_PLAN, "该日没有正式计划");
        }
        if (!clock.instant().isBefore(days.day(LocalDate.parse(plan.getBusinessDate())).end())) {
            throw error(HttpStatus.CONFLICT, PLAN_LAYER_FROZEN, "该业务日的计划层已冻结");
        }
        return plan;
    }

    private static Item requirePlanItem(List<Item> items, long id) {
        return requireCurrentItem(findPlanItem(items, id));
    }

    private static Item findPlanItem(List<Item> items, long id) {
        return items.stream().filter(item -> item.planItemId() == id).findFirst().orElse(null);
    }

    private static Item requireCurrentItem(Item item) {
        if (item == null) {
            throw error(HttpStatus.CONFLICT, PLAN_ITEM_NOT_IN_CURRENT_PLAN, "计划项不在当前正式计划");
        }
        return item;
    }

    private long newIdentity(LocalDate date, Instant now) {
        long id = nextId();
        planItems.insert(new PlanItem(id, date.toString(), now.toEpochMilli(), false));
        return id;
    }

    private void appendPlanVersion(long plan, String date, int number, List<Item> items, long operation, Instant now) {
        long version = nextId();
        planVersions.insert(new PlanVersion(version, plan, date, number, operation, now.toEpochMilli()));
        Map<ReviewRoundKey, PlanningRoundFacts> reviews = planningFacts(
            items.stream().filter(item -> item.reviewDueDate() == null).toList(), LocalDate.parse(date));
        versionRows.insert(items.stream().map(item -> {
            PlanVersionItem row = new PlanVersionItem();
            row.setPlanVersionId(version);
            row.setAiReason(item.aiReason());
            ReviewRefVO review = reviewRef(item, reviews);
            if (review != null) {
                row.setReviewDueDate(review.dueDate().toString());
            }
            row.setWorkIntent(item.workIntent());
            if (item.delayedRest() != null) {
                row.setRestDelayMinutes(item.delayedRest().delayMinutes());
                row.setDelayedRestMinutes(item.delayedRest().restMinutes());
            }
            writeSnapshot(row, date, item);
            return row;
        }).toList());
    }

    private void advancePlan(DayPlan plan, List<Item> items, long operation, Instant now) {
        DayPlan patch = new DayPlan();
        patch.setId(plan.getId());
        patch.setVersion(plan.getVersion());
        patch.setCurrentVersionNo(plan.getCurrentVersionNo() + 1);
        patch.setUpdatedAt(now.toEpochMilli());
        if (mapper.updateById(patch) != 1) {
            throw new IllegalStateException("正式计划版本更新影响行数异常");
        }
        appendPlanVersion(plan.getId(), plan.getBusinessDate(), patch.getCurrentVersionNo(), items, operation, now);
    }

    private FormalPlanSummaryVO summary(DayPlan plan) {
        return summary(plan, currentItems(plan));
    }

    private static int lifeCount(List<Item> items) {
        return (int)items.stream().filter(item -> item.kind() == PlanItemKind.LIFE).count();
    }

    private static FormalPlanSummaryVO summary(DayPlan plan, List<Item> items) {
        return new FormalPlanSummaryVO(
            LocalDate.parse(plan.getBusinessDate()),
            items.size(),
            lifeCount(items),
            plan.getVersion(),
            at(plan.getPublishedAt()),
            plan.getCurrentVersionNo(),
            plan.getCurrentVersionNo());
    }

    private static TimeRange range(Item item) {
        return new TimeRange(at(item.startAt()), at(item.endAt()));
    }

    private static int minutes(Item item) {
        return Math.toIntExact((item.endAt() - item.startAt()) / 60_000);
    }

    private static Map<Long, Item> byId(List<Item> items) {
        Map<Long, Item> indexed = new java.util.LinkedHashMap<>();
        items.forEach(item -> indexed.put(item.planItemId(), item));
        return indexed;
    }

    private static Long cursor(String encoded) {
        if (encoded == null) {
            return null;
        }
        try {
            return Long.parseLong(new String(java.util.Base64.getUrlDecoder().decode(encoded),
                java.nio.charset.StandardCharsets.US_ASCII));
        } catch (IllegalArgumentException invalid) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "无效的分页游标");
        }
    }

    private static String cursor(long value) {
        return java.util.Base64.getUrlEncoder().withoutPadding()
            .encodeToString(text(value).getBytes(java.nio.charset.StandardCharsets.US_ASCII));
    }

    private long nextId() {
        return identifiers.nextId(this).longValue();
    }

    private static String text(long id) {
        return Long.toString(id);
    }

    private static long millis(OffsetDateTime dateTime) {
        return dateTime.toInstant().toEpochMilli();
    }

    private static OffsetDateTime at(long millis) {
        return Instant.ofEpochMilli(millis).atOffset(ZoneOffset.UTC);
    }

    private static BusinessException notFound() {
        return error(HttpStatus.NOT_FOUND, NOT_FOUND, "找不到该计划或计划项");
    }

    private static BusinessException error(HttpStatus status, ProblemCode code, String detail) {
        return new BusinessException(status, code, detail);
    }
}
