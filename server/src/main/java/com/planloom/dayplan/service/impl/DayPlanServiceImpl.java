package com.planloom.dayplan.service.impl;

import com.planloom.config.ReadSnapshotCache;
import cn.hutool.core.util.NumberUtil;
import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.audit.service.AuditService.ReplayRecord;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.WriteReceipt;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DraftChanged;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.exception.VersionConflictField;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.mapper.DayPlanMapper.Item;
import com.planloom.dayplan.mapper.DayPlanMapper.Revision;
import com.planloom.dayplan.mapper.DayPlanMapper;
import com.planloom.dayplan.mapper.DayPlanMapper.ItemSnapshot;
import com.planloom.dayplan.mapper.DraftMapper;
import com.planloom.dayplan.mapper.DraftRevisionItemMapper;
import com.planloom.dayplan.mapper.DraftRevisionMapper;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.mapper.PlanVersionItemMapper;
import com.planloom.dayplan.mapper.PlanVersionMapper;
import com.planloom.dayplan.model.dto.DayPlanReplanDTO;
import com.planloom.dayplan.model.dto.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.CreateDayPlanItemDTO;
import com.planloom.dayplan.model.dto.CreateDraftItemDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO.AddPlanItemChangeDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO.MovePlanItemChangeDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO.RemovePlanItemChangeDTO;
import com.planloom.dayplan.model.dto.PublishDraftDTO;
import com.planloom.dayplan.model.dto.RejectDraftDTO;
import com.planloom.dayplan.model.dto.ReplaceDraftDTO;
import com.planloom.dayplan.model.dto.ReplaceDraftItemDTO;
import com.planloom.dayplan.model.dto.UpdateDraftItemDTO;
import com.planloom.dayplan.model.dto.UnscheduledTaskDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.entity.BasePlanItemSnapshot;
import com.planloom.dayplan.model.entity.DayPlan;
import com.planloom.dayplan.model.entity.Draft;
import com.planloom.dayplan.model.entity.DraftRevision;
import com.planloom.dayplan.model.entity.DraftRevisionItem;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.model.entity.PlanVersion;
import com.planloom.dayplan.model.entity.PlanVersionItem;
import com.planloom.dayplan.model.enums.AdjudicationOutcome;
import com.planloom.dayplan.model.enums.AiRevisionKind;
import com.planloom.dayplan.model.enums.CapacityStatus;
import com.planloom.dayplan.model.enums.DiffSource;
import com.planloom.dayplan.model.enums.DraftAction;
import com.planloom.dayplan.model.enums.DraftBlockReason;
import com.planloom.dayplan.model.enums.DraftChangeKind;
import com.planloom.dayplan.model.enums.DraftItemAction;
import com.planloom.dayplan.model.enums.DraftItemField;
import com.planloom.dayplan.model.enums.DraftRevisionKind;
import com.planloom.dayplan.model.enums.DraftStatus;
import com.planloom.dayplan.model.enums.PlanItemAction;
import com.planloom.dayplan.model.enums.PlanItemBlockReason;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.model.enums.PlanVersionChangeKind;
import com.planloom.dayplan.model.enums.PlanVersionOrigin;
import com.planloom.dayplan.model.enums.SchedulingConflictType;
import com.planloom.dayplan.model.vo.DayPlanReplanReceiptVO;
import com.planloom.dayplan.model.vo.AiRationaleVO;
import com.planloom.dayplan.model.vo.AiRevisionSummaryVO;
import com.planloom.dayplan.model.vo.CapacityConflictDetailVO;
import com.planloom.dayplan.model.vo.CapacitySnapshotVO;
import com.planloom.dayplan.model.vo.CreateDayPlanReceiptVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.DraftAdjudicationVO;
import com.planloom.dayplan.model.vo.DraftBlockedActionVO;
import com.planloom.dayplan.model.vo.DraftDiffSummaryVO;
import com.planloom.dayplan.model.vo.DraftHistoryPageVO;
import com.planloom.dayplan.model.vo.DraftHistoryVO;
import com.planloom.dayplan.model.vo.DraftItemChangeVO;
import com.planloom.dayplan.model.vo.DraftItemVO;
import com.planloom.dayplan.model.vo.DependencyConflictDetailVO;
import com.planloom.dayplan.model.vo.NotSchedulableConflictDetailVO;
import com.planloom.dayplan.model.vo.MissingBreakConflictDetailVO;
import com.planloom.dayplan.model.vo.TaskRefVO;
import com.planloom.dayplan.model.vo.UnscheduledTaskVO;
import com.planloom.dayplan.mapper.DayPlanMapper.UnscheduledRow;
import com.planloom.dayplan.model.vo.DraftRecordVO;
import com.planloom.dayplan.model.vo.DraftRevisionItemVO;
import com.planloom.dayplan.model.vo.DraftRevisionVO;
import com.planloom.dayplan.model.vo.DraftSummaryVO;
import com.planloom.dayplan.model.vo.DraftVO;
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
import com.planloom.repetition.model.vo.ReviewRoundVO;
import com.planloom.repetition.model.vo.ReviewRoundVO.RoundPlanItemVO;
import com.planloom.task.service.TaskQueryService.ReviewTaskFacts;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierPass;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.repetition.service.ReviewRoundQueryService.PlanningRoundFacts;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ColorKey;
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
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import com.planloom.task.model.enums.NotSchedulableReason;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.PlanTaskFacts;
import com.planloom.task.model.vo.TaskDetailVO.PredecessorVO;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_UNAVAILABLE;
import static com.planloom.common.exception.ProblemCode.DATE_NOT_OPEN;
import static com.planloom.common.exception.ProblemCode.DRAFT_CHANGED;
import static com.planloom.common.exception.ProblemCode.FIXED_OCCUPATION_OVERLAP;
import static com.planloom.common.exception.ProblemCode.DRAFT_EXPIRED;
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
import static com.planloom.common.exception.ProblemCode.SCHEDULING_CONFLICTS_UNRESOLVED;
import static com.planloom.common.exception.ProblemCode.START_OUTSIDE_BUSINESS_DATE;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static com.planloom.dayplan.service.DayPlanIds.id;

/**
 * 聚合日计划页面数据，并在事务中维护草稿修订与正式计划版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DayPlanServiceImpl implements DayPlanService {
    /**
     * 草稿幂等记录使用的资源类型。
     */
    private static final String DRAFT = "DRAFT";
    /**
     * 正式计划幂等记录使用的资源类型。
     */
    private static final String PLAN = "DAY_PLAN";
    /**
     * 正式计划项幂等记录使用的资源类型。
     */
    private static final String ITEM = "PLAN_ITEM";
    /** 一次提交用户确认的整天重排。 */
    private static final String APPLY_DAY_PLAN_REPLAN = "applyDayPlanReplan";
    private static final String APPLY_PLAN_ITEM_CHANGE = "applyPlanItemChange";
    private static final String CREATE_PLAN_ITEM = "createPlanItem";
    private static final String UPDATE_PLAN_ITEM = "updatePlanItem";
    private static final String DELETE_PLAN_ITEM = "deletePlanItem";
    /** 草稿审核响应中的字段显示顺序。 */
    private static final List<DraftItemField> REVIEW_DRAFT_FIELDS = List.of(DraftItemField.TIME_RANGE,
        DraftItemField.KIND, DraftItemField.TASK, DraftItemField.REVIEW, DraftItemField.ACTIVITY_TAG);

    private final ReadSnapshotCache<DayRequest, DayPlanVO> recent;
    private final PlanVersionItemMapper versionRows;
    private final DraftRevisionItemMapper draftRows;
    private final DayPlanMapper mapper;
    private final DraftMapper drafts;
    private final DraftRevisionMapper draftRevisions;
    private final PlanItemMapper planItems;
    private final PlanVersionMapper planVersions;
    private final AuditService audit;
    private final BusinessDayService days;
    private final ScheduleService schedule;
    private final ExecutionService execution;
    private final TaskQueryService taskQuery;
    private final ReviewRoundQueryService reviewRounds;
    private final ReviewPassLookupService reviewPasses;
    private final Clock clock;
    private final IdentifierGenerator identifiers;

    @Override
    public DayPlanVO dayPlan(LocalDate date, boolean mcp) {
        Instant now = clock.instant();
        DayPlanVO view = recent.read(days.currentDate(now), new DayRequest(date, mcp),
            cached -> currentHints(cached, now), () -> readDay(date, mcp, now, false));
        return mcp ? view : view.at(now);
    }

    /**
     * 日计划查询的日期与展示渠道。
     *
     * @author silas
     * @since 2026-12-01
     */
    private record DayRequest(LocalDate date, boolean mcp) {
    }

    private static boolean currentHints(DayPlanVO view, Instant now) {
        BusinessDayVO day = view.day();
        DayRelation relation = now.isBefore(day.startAt().toInstant()) ? DayRelation.FUTURE
            : now.isBefore(day.endAt().toInstant()) ? DayRelation.TODAY : DayRelation.PAST;
        return relation == day.relation() && view.items().stream().allMatch(item -> item.hints().equals(
            hints(item.timeRange(), item.execution(), running(item.execution()), now)));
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
            return new DayPlanVO(day, null, null, List.of(), null, List.of(),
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
            return new DayPlanVO(day, null, formalPlan, views, null, List.of(), status, unplannedActivities, List.of(),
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
        DraftSummaryVO draftSummary = null;
        Draft draft = drafts.active(date.toString());
        if (draft != null) {
            DraftVO draftView = draftView(draft, effective, mcp);
            draftSummary = new DraftSummaryVO(draftView.draftId(), draft.getVersion(), draftView.expired(),
                draftView.items().size(), draftView.latestAiRevision(), draftView.schedulingConflicts().size());
        }
        return new DayPlanVO(responseDay, draftSummary, formalPlan, views, execution.runningTimer().orElse(null),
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
        PlanItem identity = requireItemIdentity(id);
        DayPlan plan = itemPlan(identity);
        List<Item> items = currentItems(plan);
        Item item = requirePlanItem(items, id);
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
    public DraftVO draft(LocalDate date, boolean mcp) {
        Instant now = clock.instant();
        Draft draft = drafts.active(date.toString());
        return draft == null ? null : draftView(draft, schedule.effectiveDay(date), mcp, now);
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
            mapper.insert(new DayPlan(planId, businessDate, null, 1, 0L, now.toEpochMilli(), now.toEpochMilli(),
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
            items.add(newItem(newIdentity(day.date(), now), tag, input.timeRange(), reason,
                day, input.kind(), taskId, review));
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
    public Replay<DraftVO> replaceDraft(LocalDate date, String key, ReplaceDraftDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, "replaceDraft", true, request, date);
        return receipt.write(record -> draftView(requiredDraft(record.resourceId()), true), () -> {
            Instant now = clock.instant();
            Draft current = validateDraftReplacement(date, request, now);

            Day day = days.fix(date);
            EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
            long target = current == null ? nextId() : current.getId();
            if (current == null) {
                drafts.insert(new Draft(
                    target,
                    date.toString(),
                    DraftStatus.ACTIVE.name(),
                    null,
                    null,
                    0L,
                    now.toEpochMilli(),
                    now.toEpochMilli()));
            }
            List<Item> items = replacementDraftItems(current, request.items(), day, now);
            rejectFixedOverlaps(items, effective);
            List<SchedulingConflictVO> conflicts = conflicts(items, effective, true).stream()
                .filter(conflict -> conflict.type() != SchedulingConflictType.SLEEP_OR_FREE_TIME)
                .toList();
            if (!conflicts.isEmpty()) {
                boolean blockedTask =
                    conflicts.stream().anyMatch(conflict -> conflict.type() == SchedulingConflictType.NOT_SCHEDULABLE);
                throw conflicts(HttpStatus.UNPROCESSABLE_CONTENT,
                    blockedTask ? TASK_NOT_SCHEDULABLE : SCHEDULING_CONFLICTS, conflicts);
            }
            Map<Long, String> unscheduled = validateUnscheduled(request.unscheduledTasks());
            long operationId = receipt.operation(now);
            CapacityStatus capacity =
                effective.configured() ? CapacityStatus.CONFIGURED : CapacityStatus.SCHEDULE_NOT_CONFIGURED;
            Integer allocatable = effective.budget().allocatableMinutes();
            long revision = nextId();
            int revisionNo = current == null ? 1 : Math.toIntExact(current.getVersion() + 2);
            if (current != null) {
                transitionDraft(current, null, null, now);
            }
            draftRevisions.insert(new DraftRevision(
                revision,
                target,
                date.toString(),
                revisionNo,
                request.aiSummary().orElse(null),
                capacity.name(),
                allocatable,
                items.stream().filter(DayPlanServiceImpl::taskCategory).mapToInt(DayPlanServiceImpl::minutes).sum(),
                operationId,
                now.toEpochMilli()));
            insertDraftItems(revision, date.toString(), items);
            unscheduled.forEach((task, reason) -> mapper.insertUnscheduled(revision, task, reason));
            return receipt.save(
                current == null ? 201 : 200,
                DRAFT,
                target,
                operationId,
                now,
                draftView(requiredDraft(target), effective, true, now));
        });
    }

    private Draft validateDraftReplacement(LocalDate date, ReplaceDraftDTO request, Instant now) {
        if (ObjectUtil.notEqual(date, days.currentDate(now).plusDays(1))) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, DATE_NOT_OPEN, "只能为下一业务日期生成草稿");
        }
        if (mapper.plan(date.toString()) != null || days.day(date).published()) {
            throw error(HttpStatus.CONFLICT, PLAN_ALREADY_PUBLISHED, "该业务日期已有正式计划");
        }
        boolean hasDraftIdentity = request.draftId().isPresent() && request.baseDraftVersion().isPresent();
        if (!hasDraftIdentity || !request.aiSummary().isPresent()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "缺少草稿身份、版本或 AI 说明");
        }
        String draftId = request.draftId().orElse(null);
        Long version = request.baseDraftVersion().orElse(null);
        if ((draftId == null) != (version == null)) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "草稿身份与版本必须同时提供");
        }
        Draft current = drafts.active(date.toString());
        Draft requested = draftId == null ? null : drafts.selectById(id(draftId));
        boolean requestedForDate = requested != null && date.toString().equals(requested.getBusinessDate());
        if (draftId != null && !requestedForDate) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "草稿身份与业务日期不匹配");
        }
        boolean currentMatches = current == null ? draftId == null
            : text(current.getId()).equals(draftId) && current.getVersion().equals(version);
        if (!currentMatches) {
            throw draftChanged(draftId, requested, current);
        }
        return current;
    }

    private Map<Long, String> validateUnscheduled(List<UnscheduledTaskDTO> requests) {
        Map<Long, String> reasons = new LinkedHashMap<>();
        for (UnscheduledTaskDTO task : requests) {
            if (reasons.putIfAbsent(id(task.taskId()), task.reason()) != null) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "未安排的任务不可重复");
            }
        }
        if (!taskQuery.referencesExist(reasons.keySet())) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "未安排的任务不存在");
        }
        return reasons;
    }

    private List<Item> replacementDraftItems(
        Draft current,
        List<ReplaceDraftItemDTO> inputItems,
        Day day,
        Instant now) {
        Set<Long> known = current == null ? Set.of() : new HashSet<>(mapper.draftItemIdentities(current.getId()));
        Set<Long> submitted = new HashSet<>();
        Map<Long, Item> previous = current == null ? Map.of() : byId(currentDraftItems(current.getId()));
        List<Item> items = new ArrayList<>();
        Set<Long> tagIds = inputItems.stream().map(ReplaceDraftItemDTO::activityTagId)
            .filter(NumberUtil::isLong).map(Long::parseLong).collect(Collectors.toSet());
        Map<Long, ActivityTagVO> requestedTags = schedule.tags(tagIds);
        Set<ReviewRoundKey> keys = inputItems.stream().map(ReplaceDraftItemDTO::review).filter(Objects::nonNull)
            .map(DayPlanServiceImpl::reviewKey).collect(Collectors.toSet());
        Map<ReviewRoundKey, PlanningRoundFacts> reviews = reviewRounds.planningFacts(keys, day.date());
        for (ReplaceDraftItemDTO input : inputItems) {
            ReviewRoundKey review = reviewKey(input.review());
            Long taskId = planTaskId(input.kind(), input.taskId(), review, reviews);
            if (!input.aiReason().isPresent()) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "请提供安排理由或 null");
            }
            long itemId;
            if (input.planItemId() == null) {
                itemId = newIdentity(day.date(), now);
            } else {
                itemId = id(input.planItemId());
                if (!known.contains(itemId) || !submitted.add(itemId)) {
                    throw error(
                        HttpStatus.UNPROCESSABLE_CONTENT,
                        REFERENCE_INVALID,
                        "计划项必须属于当前草稿且不可重复");
                }
            }
            Item old = previous.get(itemId);
            String rawTag = input.activityTagId();
            if (!NumberUtil.isLong(rawTag)) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "对象标识无效");
            }
            Item proposed = newItem(
                itemId,
                availableTag(requestedTags.get(Long.valueOf(rawTag)), input.kind()),
                input.timeRange(),
                input.aiReason().orElse(null),
                day,
                input.kind(),
                taskId,
                review);
            if (old != null && old.kind() == PlanItemKind.LIFE && proposed.kind() == PlanItemKind.LIFE
                && old.activityTagId() == proposed.activityTagId()) {
                proposed = new Item(
                    itemId,
                    proposed.activityTagId(),
                    proposed.startAt(),
                    proposed.endAt(),
                    old.lifeTitle(),
                    proposed.aiReason());
            }
            items.add(proposed);
        }
        return items;
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DraftVO> createDraftItem(long draft, String key, CreateDraftItemDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, "createDraftItem", false, request, draft);
        return receipt.write(this::replayedDraftEdit, () -> {
            Draft active = active(draft, null);
            if (request.baseDraftVersion() > active.getVersion()) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "草稿版本不存在");
            }
            Instant now = clock.instant();
            LocalDate date = LocalDate.parse(active.getBusinessDate());
            ReviewRoundKey review = reviewKey(request.review());
            Long taskId = newItemTask(date, request.kind(), request.taskId(), review);
            EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
            List<Item> items = new ArrayList<>(currentDraftItems(draft));
            Item item = checkedNewItem(date, newIdentity(date, now), request.kind(), request.activityTagId(),
                request.timeRange(), taskId, review, effective);
            items.add(item);
            return saveDraftEdit(active, items, receipt, 201, now);
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DraftVO> updateDraftItem(long draft, long id, String key, UpdateDraftItemDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, "updateDraftItem", false, request, List.of(draft, id));
        return receipt.write(this::replayedDraftEdit, () -> {
            if (request.taskId() == null && request.timeRange() == null && request.activityTagId() == null) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "请提供要修改的字段");
            }
            Draft active = active(draft, null);
            List<Revision> revisions = mapper.revisions(List.of(draft));
            List<Item> currentItems = draftItems(revisions.getLast().id());
            Item actual = byId(currentItems).get(id);
            LocalDate date = LocalDate.parse(active.getBusinessDate());
            Item base = byId(draftItems(baseRevision(revisions, request.baseDraftVersion()).id())).get(id);
            if (base == null) {
                throw notFound();
            }
            Item reference = actual == null ? base : actual;
            Day day = days.day(date);
            long tag = request.activityTagId() == null ? reference.activityTagId() : id(request.activityTagId());
            TimeRange range = request.timeRange() == null ? range(reference) : resolve(request.timeRange(), day);
            validateReviewRange(reference.kind(), range, day);
            if (request.taskId() != null && base.kind() != PlanItemKind.TASK) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "只有任务计划项可以修改关联任务");
            }
            Long taskId = request.taskId() == null ? reference.taskId() : Long.valueOf(id(request.taskId()));
            Item proposed = new Item(
                id,
                tag,
                millis(range.startAt()),
                millis(range.endAt()),
                reference.lifeTitle(),
                reference.aiReason(),
                reference.kind(),
                taskId,
                reference.review());
            checkDraftFields(
                active,
                revisions,
                base,
                actual,
                proposed,
                request.timeRange() != null,
                request.activityTagId() != null,
                request.taskId() != null,
                false);
            EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
            Item verified = draftItemTag(proposed, reference);
            rejectFixedOverlaps(List.of(verified), effective);
            if (!Objects.equals(verified.taskId(), reference.taskId())
                || verified.startAt() != reference.startAt() || verified.endAt() != reference.endAt()) {
                rejectUnmetDependencies(verified);
            }
            List<Item> changed = currentItems.stream().map(item -> item.planItemId() == id ? verified : item).toList();
            return saveDraftEdit(active, changed, receipt, 200, clock.instant());
        });
    }

    private Item draftItemTag(Item proposed, Item reference) {
        if (proposed.activityTagId() == reference.activityTagId()) {
            return proposed;
        }
        ActivityTagVO tag = availableTag(text(proposed.activityTagId()), proposed.kind());
        if (taskCategory(proposed)) {
            return proposed;
        }
        return new Item(proposed.planItemId(), proposed.activityTagId(), proposed.startAt(), proposed.endAt(),
            tag.name(), proposed.aiReason());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DraftVO> deleteDraftItem(long draft, long id, long basedOn, String key) {
        WriteReceipt receipt = new WriteReceipt(audit, key, "deleteDraftItem", false, basedOn, List.of(draft, id));
        return receipt.write(this::replayedDraftEdit, () -> {
            Draft active = active(draft, null);
            List<Revision> revisions = mapper.revisions(List.of(draft));
            List<Item> currentItems = draftItems(revisions.getLast().id());
            Item base = byId(draftItems(baseRevision(revisions, basedOn).id())).get(id);
            if (base == null) {
                throw notFound();
            }
            Item actual = byId(currentItems).get(id);
            Instant now = clock.instant();
            if (actual == null) {
                long op = revisions.getLast().operationId();
                return receipt.save(200, DRAFT, draft, op, now, draftView(active, false));
            }
            checkDraftFields(active, revisions, base, actual, null, true, true, true, true);
            List<Item> changed = currentItems.stream().filter(item -> item.planItemId() != id).toList();
            return saveDraftEdit(active, changed, receipt, 200, now);
        });
    }

    private DraftVO replayedDraftEdit(AuditService.ReplayRecord record) {
        return draftView(requiredDraft(record.resourceId()), false);
    }

    private FormalPlanSummaryVO replayedFormalPlan(AuditService.ReplayRecord record) {
        return summary(mapper.selectById(record.resourceId()));
    }

    @Override
    public Replay<FormalPlanSummaryVO> readPublishResult(long id, String key, PublishDraftDTO request) {
        return new WriteReceipt(audit, key, "publishDraft", false, request, id).replay(this::replayedFormalPlan);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<FormalPlanSummaryVO> publish(long id, String key, PublishDraftDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, "publishDraft", false, request, id);
        return receipt.write(this::replayedFormalPlan, () -> {
            Draft draft = active(id, request.baseDraftVersion());
            EffectiveScheduleDayVO effective = schedule.effectiveDay(LocalDate.parse(draft.getBusinessDate()));
            if (!effective.configured()) {
                throw error(HttpStatus.CONFLICT, SCHEDULE_NOT_CONFIGURED, "请先配置作息");
            }
            if (mapper.plan(draft.getBusinessDate()) != null) {
                throw error(HttpStatus.CONFLICT, PLAN_ALREADY_PUBLISHED, "该业务日期已有正式计划");
            }
            DraftRevision revision = draftRevisions.latest(id);
            List<Item> items = draftItems(revision.getId());
            List<SchedulingConflictVO> conflicts = conflicts(items, effective, false);
            if (!conflicts.isEmpty()) {
                throw conflicts(HttpStatus.CONFLICT, SCHEDULING_CONFLICTS_UNRESOLVED, conflicts);
            }
            Instant now = clock.instant();
            long operationId = receipt.operation(now);
            long planId = nextId();
            transitionDraft(draft, DraftStatus.PUBLISHED.name(), null, now);
            days.markPublished(LocalDate.parse(draft.getBusinessDate()), now);
            List<Revision> revisions = mapper.revisions(List.of(id));
            boolean aiGenerated = revisions.stream().anyMatch(row -> OperationChannel.MCP.name().equals(row.channel()));
            boolean webEdited = revisions.stream().anyMatch(row -> OperationChannel.WEB.name().equals(row.channel()));
            mapper.insert(new DayPlan(
                planId,
                draft.getBusinessDate(),
                revision.getId(),
                1,
                0L,
                now.toEpochMilli(),
                now.toEpochMilli(),
                aiGenerated,
                webEdited));
            appendPlanVersion(planId, draft.getBusinessDate(), 1, items, operationId, now);
            items.forEach(item -> execution.initialize(item.planItemId(), now));
            return receipt.save(
                201,
                PLAN,
                planId,
                operationId,
                now,
                summary(mapper.selectById(planId), items));
        });
    }

    @Override
    public Replay<DraftRecordVO> readRejectResult(long id, String key, RejectDraftDTO request) {
        return audit.replay(key, "rejectDraft", false, request, id,
            record -> draftRecord(requiredDraft(record.resourceId())));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DraftRecordVO> reject(long id, String key, RejectDraftDTO request) {
        WriteReceipt receipt = new WriteReceipt(audit, key, "rejectDraft", false, request, id);
        return receipt.write(record -> draftRecord(requiredDraft(record.resourceId())), () -> {
            if (!request.reason().isPresent()) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "请提供拒绝理由或 null");
            }
            Draft draft = active(id, request.baseDraftVersion());
            Instant now = clock.instant();
            long operationId = receipt.operation(now);
            transitionDraft(draft, DraftStatus.REJECTED.name(), request.reason().orElse(null), now);
            return receipt.save(
                200,
                DRAFT,
                id,
                operationId,
                now,
                draftRecord(requiredDraft(id)));
        });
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
            change.applyTo(items);
            List<Item> finalItems = List.copyOf(items.values());
            validateFormalItemChanges(date, finalItems, List.of(change));
            long operationId = receipt.operation(now);
            Integer versionNo = null;
            if (change.applied()) {
                initializeAddedItem(date, change, now);
                advancePlan(plan, finalItems, operationId, now);
                auditItemTimeRange(plan, change, operationId);
                versionNo = plan.getCurrentVersionNo() + 1;
            }
            return receipt.save(200, ITEM, change.id(), operationId, now,
                new Receipt<>(operationId,
                    new PlanItemChangeReceiptVO(text(plan.getId()), text(change.id()), versionNo)));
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
        PlanVersion version = planVersions.selectOne(Wrappers.<PlanVersion>query()
            .eq("day_plan_id", plan.getId()).eq("operation_id", record.operationId()));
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
            changes.forEach(change -> change.applyTo(items));
            List<Item> finalItems = List.copyOf(items.values());
            validateFormalItemChanges(date, finalItems, changes);
            long operationId = receipt.operation(now);
            Integer versionNo = null;
            if (!changes.isEmpty()) {
                changes.forEach(change -> initializeAddedItem(date, change, now));
                advancePlan(plan, finalItems, operationId, now);
                changes.forEach(change -> auditItemTimeRange(plan, change, operationId));
                versionNo = plan.getCurrentVersionNo() + 1;
            }
            List<String> affected = changes.stream().map(PlannedItemChange::id).sorted()
                .map(DayPlanServiceImpl::text).toList();
            return receipt.save(200, PLAN, plan.getId(), operationId, now,
                new Receipt<>(operationId, new DayPlanReplanReceiptVO(text(plan.getId()), affected, versionNo)));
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
        PlanVersion version = planVersions.selectOne(Wrappers.<PlanVersion>query()
            .eq("day_plan_id", planId).eq("operation_id", operationId));
        if (version == null) {
            return new Receipt<>(operationId, new DayPlanReplanReceiptVO(text(planId), List.of(), null));
        }

        // 用该操作的快照与其前一版重建原回执，避免后续写入改变结果。
        PlanVersion prior = planVersions.version(planId, version.getVersionNo() - 1);
        Map<Long, List<Item>> snapshots = versionItems(Set.of(prior.getId(), version.getId()));
        Map<Long, Item> before = byId(snapshots.getOrDefault(prior.getId(), List.of()));
        Map<Long, Item> after = byId(snapshots.getOrDefault(version.getId(), List.of()));
        List<String> affected = Stream.concat(before.keySet().stream(), after.keySet().stream()).distinct()
            .filter(itemId -> !Objects.equals(before.get(itemId), after.get(itemId)))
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
                yield new PlannedItemChange(null, placeItem(date, nextId(), input.kind(), input.activityTagId(),
                    input.taskId(), input.review(), input.timeRange(), arrangementReason(input)));
            }
            case MovePlanItemChangeDTO move -> {
                long itemId = id(move.planItemId());
                Item old = requireCurrentItem(items.get(itemId));
                Item moved = moveItem(old, requireItemIdentity(itemId), move.timeRange(), days.day(date));
                if (!old.equals(moved)) {
                    requireActiveTaskReference(moved);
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

    private void validateFormalItemChanges(LocalDate date, List<Item> finalItems, List<PlannedItemChange> changes) {
        List<Item> placed = changes.stream().filter(PlannedItemChange::applied)
            .map(PlannedItemChange::after).filter(Objects::nonNull).toList();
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
            rejectFixedOverlaps(List.of(item), schedule.effectiveDay(date));
            rejectUnmetDependencies(item);
            List<Item> items = new ArrayList<>(currentItems(plan));
            items.add(item);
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
            rejectFixedOverlaps(List.of(changed), schedule.effectiveDay(day.date()));
            if (applied) {
                if (changed.kind() == PlanItemKind.REVIEW) {
                    requireActiveTaskReference(changed);
                }
                rejectUnmetDependencies(changed);
            }
            Instant now = clock.instant();
            long operationId = receipt.operation(now);
            if (applied) {
                advancePlan(
                    plan,
                    items.stream().map(item -> item.planItemId() == id ? changed : item).toList(),
                    operationId,
                    now);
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
        Item changed = new Item(old.planItemId(), old.activityTagId(), millis(range.startAt()), millis(range.endAt()),
            old.lifeTitle(), old.aiReason(), old.kind(), old.taskId(), old.review());
        boolean applied = !old.equals(changed);
        if (applied && identity.isTimeRangeLocked()) {
            throw error(HttpStatus.CONFLICT, PLAN_ITEM_TIME_RANGE_LOCKED, "已开始执行，原定时段已锁定");
        }
        validateReviewRange(old.kind(), range, day);
        return changed;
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
            throw fieldConflict(plan.getVersion(),
                List.of(conflictField("timeRange", timeField(old), null, change, true)), true);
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
    public DraftHistoryPageVO draftHistory(LocalDate date, DraftStatus status, String before, int limit) {
        String filter = status == null ? null : status.name();
        List<Draft> page = drafts.page(date.toString(), filter, cursor(before), limit + 1);
        List<Long> ids = page.stream().limit(limit).map(Draft::getId).toList();
        Map<Long, List<Item>> snapshots = ids.isEmpty() ? Map.of() : draftSnapshots(ids, 1);
        List<Item> allItems = snapshots.values().stream().flatMap(List::stream).toList();
        Function<Long, ActivityTagRefVO> tags = references(lookupTags(allItems));
        Map<Long, PlanTaskFacts> taskFacts = historicalTaskFacts(allItems);
        Map<Long, List<Revision>> revisionsByDraft = ids.isEmpty() ? Map.of() : mapper.revisions(ids).stream()
            .collect(Collectors.groupingBy(Revision::draftId));
        Set<Long> aiRevisions = revisionsByDraft.values().stream().flatMap(List::stream)
            .filter(revision -> OperationChannel.MCP.name().equals(revision.channel()))
            .map(Revision::id).collect(Collectors.toSet());
        Map<Long, List<UnscheduledTaskVO>> unscheduled = unscheduled(aiRevisions);
        Map<ReviewRoundKey, PlanningRoundFacts> reviews = planningFacts(allItems, date);
        List<DraftHistoryVO> histories = page.stream().limit(limit).map(draft -> {
            List<DraftRevisionVO> revisions =
                revisionsByDraft.getOrDefault(draft.getId(), List.of()).reversed().stream().map(revision -> {
                    List<DraftRevisionItemVO> items = snapshots.getOrDefault(revision.id(), List.of()).stream()
                        .map(item -> new DraftRevisionItemVO(tags.apply(item.activityTagId()), item.aiReason(),
                            item.kind(), text(item.planItemId()), range(item), itemTitle(item, taskFacts),
                            taskRef(item, taskFacts), reviewRef(item, reviews)))
                        .toList();
                    DraftRevisionKind kind = OperationChannel.WEB.name().equals(revision.channel())
                        ? DraftRevisionKind.WEB_EDIT
                        : revision.revisionNo() == 1 ? DraftRevisionKind.AI_GENERATED : DraftRevisionKind.AI_UPDATED;
                    return new DraftRevisionVO(revision.aiSummary(),
                        revision.capacityStatus() == null ? null : capacity(revision),
                        source(revision), items, kind, text(revision.id()), revision.revisionNo(),
                        unscheduled.getOrDefault(revision.id(), List.of()));
                }).toList();
            return new DraftHistoryVO(draftRecord(draft), revisions);
        }).toList();
        return new DraftHistoryPageVO(histories,
            page.size() > limit ? cursor(page.get(limit - 1).getId()) : null,
            drafts.count(date.toString(), filter));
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
            List<PlanVersionItemVO> versionItems = items.stream().map(item -> new PlanVersionItemVO(
                tags.apply(item.activityTagId()), item.kind(), text(item.planItemId()), range(item),
                itemTitle(item, taskFacts), taskRef(item, taskFacts), reviewRef(item, reviews), item.aiReason()))
                .toList();
            history.add(new PlanVersionVO(sources.get(version.getOperationId()),
                first ? List.of() : planChanges(prior, items, current, taskFacts), draftOrigin, isCurrent,
                isCurrent && frozen,
                items.size(), versionItems,
                origin, number));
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
            if (ObjectUtil.equal(old, item)) {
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

    private DraftVO draftView(Draft draft, boolean mcp) {
        return draftView(draft, schedule.effectiveDay(LocalDate.parse(draft.getBusinessDate())), mcp);
    }

    private DraftVO draftView(Draft draft, EffectiveScheduleDayVO effective, boolean mcp) {
        return draftView(draft, effective, mcp, clock.instant());
    }

    private DraftVO draftView(Draft draft, EffectiveScheduleDayVO effective, boolean mcp, Instant now) {
        List<Revision> recent = mapper.recentRevisions(draft.getId());
        Revision latest = recent.getLast();
        List<Item> items = draftItems(latest.id());
        Map<Long, ActivityTagVO> activityTags = lookupTags(items);
        boolean active = DraftStatus.ACTIVE.name().equals(draft.getStatus());
        boolean expired = active && !now.isBefore(effective.endAt().toInstant());
        Map<Long, PlanTaskFacts> taskFacts =
            active && !expired ? currentPlanTaskFacts(items) : historicalTaskFacts(items);
        Map<ReviewRoundKey, PlanningRoundFacts> reviews = planningFacts(items, effective.businessDate());
        List<SchedulingConflictVO> conflicts = conflicts(items, effective, activityTags, taskFacts, reviews, false);
        ArrayList<DraftAction> allowed = new ArrayList<>();
        ArrayList<DraftBlockedActionVO> blocked = new ArrayList<>();
        if (!mcp && active) {
            if (expired) {
                for (DraftAction action : DraftAction.values()) {
                    blocked.add(new DraftBlockedActionVO(action, DraftBlockReason.EXPIRED));
                }
            } else {
                allowed.add(DraftAction.CREATE_ITEM);
                allowed.add(DraftAction.REJECT);
                if (!effective.configured()) {
                    blocked
                        .add(new DraftBlockedActionVO(DraftAction.PUBLISH, DraftBlockReason.SCHEDULE_NOT_CONFIGURED));
                } else if (!conflicts.isEmpty()) {
                    blocked.add(new DraftBlockedActionVO(DraftAction.PUBLISH, DraftBlockReason.UNRESOLVED_CONFLICTS));
                } else {
                    allowed.add(DraftAction.PUBLISH);
                }
            }
        }
        Function<Long, ActivityTagRefVO> tags = references(activityTags);
        List<DraftItemAction> itemActions = active && !expired && !mcp
            ? List.of(DraftItemAction.EDIT, DraftItemAction.DELETE) : List.of();
        Revision ai = latestAi(recent);
        AiRevisionSummaryVO aiSummary = ai == null ? null : new AiRevisionSummaryVO(
            ai.clientLabel(), ai.revisionNo() == 1 ? AiRevisionKind.GENERATED : AiRevisionKind.UPDATED,
            at(ai.createdAt()), ai.revisionNo() < latest.revisionNo());
        AiRationaleVO rationale = ai == null ? null : new AiRationaleVO(
            ai.capacityStatus() == null ? null : capacity(ai), aiSummary, ai.aiSummary(),
            unscheduled(Set.of(ai.id())).getOrDefault(ai.id(), List.of()));
        DraftDiff diff = ai != null && ai.revisionNo() > 1
            ? draftDiff(draft.getId(), mapper.revisions(List.of(draft.getId())), ai.revisionNo() - 2,
                items, tags, itemActions, taskFacts, effective.businessDate())
            : null;
        List<DraftItemVO> views = diff == null
            ? items.stream().map(item -> draftItem(item, tags, itemActions, null, null, taskFacts, reviews)).toList()
            : diff.items();
        return new DraftVO(rationale, allowed, blocked, effective.businessDate(), diff == null ? null : diff.summary(),
            text(draft.getId()), draft.getVersion(), expired, views, aiSummary,
            diff == null ? null : diff.removed(), effective.configured(), conflicts, freeSlots(items, effective));
    }

    private Map<Long, List<UnscheduledTaskVO>> unscheduled(Set<Long> revisions) {
        if (revisions.isEmpty()) {
            return Map.of();
        }
        return mapper.unscheduled(revisions).stream().collect(Collectors.groupingBy(UnscheduledRow::revisionId,
            Collectors.mapping(row -> new UnscheduledTaskVO(row.name(), row.reason(), row.taskId()),
                Collectors.toList())));
    }

    private DraftDiff draftDiff(long draft, List<Revision> revisions, int input, List<Item> items,
        Function<Long, ActivityTagRefVO> tags, List<DraftItemAction> itemActions, Map<Long, PlanTaskFacts> taskFacts,
        LocalDate date) {
        int beforeAi = input;
        while (beforeAi > 0 && OperationChannel.WEB.name().equals(revisions.get(beforeAi).channel())) {
            beforeAi--;
        }
        Map<Long, List<Item>> stored = draftSnapshots(List.of(draft), beforeAi + 1);
        Set<Long> oldTaskIds = stored.values().stream().flatMap(List::stream).map(Item::taskId)
            .filter(Objects::nonNull).filter(id -> !taskFacts.containsKey(id)).collect(Collectors.toSet());
        Map<Long, PlanTaskFacts> allTasks = new HashMap<>(taskFacts);
        allTasks.putAll(taskQuery.historicalPlanFacts(oldTaskIds));
        List<Map<Long, Item>> history = revisions.subList(beforeAi, revisions.size()).stream()
            .map(revision -> byId(stored.getOrDefault(revision.id(), List.of()))).toList();
        int prior = input - beforeAi;
        List<Map<Long, Item>> snapshots = history.subList(prior, history.size());
        Map<Long, Item> initial = snapshots.getFirst();
        List<Item> compared = new ArrayList<>(items);
        compared.addAll(initial.values());
        Map<ReviewRoundKey, PlanningRoundFacts> reviews = planningFacts(compared, date);
        Function<Long, ActivityTagRefVO> baselineTags = references(lookupTags(initial.values()));
        Map<Long, Item> actual = byId(items);
        ArrayList<DraftItemVO> views = new ArrayList<>();
        ArrayList<DraftItemVO> removed = new ArrayList<>();
        int added = 0;
        int moved = 0;
        int changed = 0;
        for (Item current : items) {
            long id = current.planItemId();
            Item old = initial.get(id);
            ArrayList<DraftItemChangeVO> changes = new ArrayList<>();
            if (old == null) {
                added++;
                changes.add(new DraftItemChangeVO(null, null, null, DraftChangeKind.ADDED,
                    diffSources(snapshots, revisions, input, id, null)));
            } else {
                for (DraftItemField field : REVIEW_DRAFT_FIELDS) {
                    if (Objects.equals(diffField(old, field), diffField(current, field))) {
                        continue;
                    }
                    List<DiffSource> sources = diffSources(snapshots, revisions, input, id, field);
                    changes.add(reviewDraftChange(field, old, baselineTags, allTasks, reviews, sources));
                    if (field == DraftItemField.TIME_RANGE) {
                        moved++;
                    } else {
                        changed++;
                    }
                }
            }
            views.add(
                draftItem(current, tags, itemActions, changes, adjudications(history, prior, id), allTasks, reviews));
        }
        for (Item old : initial.values()) {
            if (!actual.containsKey(old.planItemId())) {
                DraftItemChangeVO change = new DraftItemChangeVO(null, null, null, DraftChangeKind.REMOVED,
                    diffSources(snapshots, revisions, input, old.planItemId(), null));
                removed.add(draftItem(old, baselineTags, List.of(), List.of(change), List.of(), allTasks, reviews));
            }
        }
        return new DraftDiff(new DraftDiffSummaryVO(added, changed, moved, removed.size()), views, removed);
    }

    private static DraftItemChangeVO reviewDraftChange(DraftItemField field, Item old,
        Function<Long, ActivityTagRefVO> tags, Map<Long, PlanTaskFacts> tasks,
        Map<ReviewRoundKey, PlanningRoundFacts> reviews, List<DiffSource> sources) {
        DraftChangeKind kind =
            field == DraftItemField.TIME_RANGE ? DraftChangeKind.MOVED : DraftChangeKind.FIELD_CHANGED;
        return new DraftItemChangeVO(field == DraftItemField.ACTIVITY_TAG ? tags.apply(old.activityTagId()) : null,
            field == DraftItemField.TIME_RANGE ? range(old) : null, field, kind, sources,
            field == DraftItemField.KIND ? old.kind() : null,
            field == DraftItemField.TASK ? taskRef(old, tasks) : null,
            field == DraftItemField.REVIEW ? reviewRef(old, reviews) : null);
    }

    /**
     * 相对于 AI 更新前基准修订的差异汇总、当前项及移除项。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record DraftDiff(DraftDiffSummaryVO summary, List<DraftItemVO> items, List<DraftItemVO> removed) {
    }

    private static List<DraftAdjudicationVO> adjudications(List<Map<Long, Item>> history, int beforeAi, long id) {
        ArrayList<DraftAdjudicationVO> adjudications = new ArrayList<>();
        Item prior = history.get(beforeAi).get(id);
        Item ai = history.get(beforeAi + 1).get(id);
        if (prior == null || ai == null) {
            return adjudications;
        }
        for (DraftItemField field : List.of(DraftItemField.TIME_RANGE, DraftItemField.ACTIVITY_TAG,
            DraftItemField.TASK)) {
            for (int index = 1; index <= beforeAi; index++) {
                Item before = history.get(index - 1).get(id);
                Item after = history.get(index).get(id);
                if (before != null && after != null
                    && ObjectUtil.notEqual(diffField(before, field), diffField(after, field))) {
                    AdjudicationOutcome outcome = ObjectUtil.equal(diffField(prior, field), diffField(ai, field))
                        ? AdjudicationOutcome.AI_KEPT_WEB_EDIT : AdjudicationOutcome.AI_CHANGED_WEB_EDIT;
                    adjudications.add(new DraftAdjudicationVO(field, outcome));
                    break;
                }
            }
        }
        return adjudications;
    }

    private static List<DiffSource> diffSources(List<Map<Long, Item>> snapshots, List<Revision> revisions,
        int from, long id, DraftItemField field) {
        LinkedHashSet<DiffSource> sources = new LinkedHashSet<>();
        for (int index = 1; index < snapshots.size(); index++) {
            Item old = snapshots.get(index - 1).get(id);
            Item item = snapshots.get(index).get(id);
            if (ObjectUtil.notEqual(diffField(old, field), diffField(item, field))) {
                sources.add(revisions.get(from + index).channel().equals("MCP") ? DiffSource.AI : DiffSource.WEB);
            }
        }
        return List.copyOf(sources);
    }

    private static Object diffField(Item item, DraftItemField field) {
        if (item == null) {
            return null;
        }
        return switch (field) {
            case TIME_RANGE -> range(item);
            case ACTIVITY_TAG -> item.activityTagId();
            case TASK -> item.taskId();
            case REVIEW -> item.review();
            case KIND -> item.kind();
            case null -> item.planItemId();
        };
    }

    private static DraftItemVO draftItem(Item item, Function<Long, ActivityTagRefVO> tags,
        List<DraftItemAction> actions,
        List<DraftItemChangeVO> changes, List<DraftAdjudicationVO> adjudications, Map<Long, PlanTaskFacts> taskFacts,
        Map<ReviewRoundKey, PlanningRoundFacts> reviews) {
        return new DraftItemVO(tags.apply(item.activityTagId()), adjudications, item.aiReason(), actions, changes,
            item.kind(), text(item.planItemId()), minutes(item), range(item), itemTitle(item, taskFacts),
            taskRef(item, taskFacts), reviewRef(item, reviews));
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
            task == null ? item.lifeTitle() : task.name(), task, review);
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
        List<SchedulingConflictVO> warnings = conflicts(items, effective, tags, tasks, reviews, false);
        Set<String> completedOrFrozen = items.stream().filter(item -> item.review() != null)
            .filter(item -> day.planLayerFrozen() || passedOnDate(reviews.get(item.review()), day.businessDate()))
            .map(item -> text(item.planItemId())).collect(Collectors.toSet());
        return warnings.stream().filter(warning -> warning.type() != SchedulingConflictType.NOT_SCHEDULABLE
            || !completedOrFrozen.contains(warning.planItemIds().getFirst())).toList();
    }

    private static boolean passedOnDate(PlanningRoundFacts facts, LocalDate date) {
        return facts != null && date.equals(facts.state().passBusinessDate());
    }

    private static Map<ReviewRoundKey, ReviewRoundVO> formalReviews(List<Item> items,
        Map<ReviewRoundKey, PlanningRoundFacts> reviews) {
        Map<ReviewRoundKey, List<RoundPlanItemVO>> groups = items.stream().filter(item -> item.review() != null)
            .collect(Collectors.groupingBy(Item::review, Collectors
                .mapping(item -> new RoundPlanItemVO(text(item.planItemId()), range(item)), Collectors.toList())));
        Map<ReviewRoundKey, ReviewRoundVO> views = HashMap.newHashMap(groups.size());
        groups.forEach((key, group) -> {
            PlanningRoundFacts facts = reviews.get(key);
            if (facts != null && facts.reference() != null) {
                ReviewTaskFacts source = facts.task();
                ReviewRefVO ref = facts.reference();
                views.put(key, new ReviewRoundVO(ref.reviewSequenceId(), ref.round(), ref.dueDate(),
                    source.task().name(), Objects.requireNonNullElse(source.lockedScope(), ""),
                    Objects.requireNonNullElse(source.completionCriteria(), ""), facts.state().passConfirmedAt(),
                    group));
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

    private Draft active(long id, Long expected) {
        Draft requested = requiredDraft(id);
        Draft current = drafts.active(requested.getBusinessDate());
        if (current == null || current.getId() != id) {
            throw draftChanged(text(id), requested, current);
        }
        if (expected != null && !expected.equals(current.getVersion())) {
            throw draftChanged(text(id), requested, current);
        }
        if (expired(current)) {
            throw error(HttpStatus.CONFLICT, DRAFT_EXPIRED, "草稿已过期");
        }
        return current;
    }

    /**
     * 草稿在其业务日结束时过期，按该日期固定的日界判断。
     */
    private boolean expired(Draft draft) {
        return !clock.instant().isBefore(days.day(LocalDate.parse(draft.getBusinessDate())).end());
    }

    private BusinessException draftChanged(String id, Draft requested, Draft current) {
        Draft latest = current == null ? requested : current;
        LastChange change = null;
        JsonNullable<OffsetDateTime> latestAiRevisionAt = JsonNullable.undefined();
        if (latest != null) {
            List<Revision> revisions = mapper.recentRevisions(latest.getId());
            Revision ai = current == null ? null : latestAi(revisions);
            Long rejected = DraftStatus.REJECTED.name().equals(latest.getStatus())
                ? mapper.rejectionOperation(latest.getId()) : null;
            change = rejected == null ? source(revisions.getLast()) : audit.source(rejected);
            if (DraftStatus.PUBLISHED.name().equals(latest.getStatus())) {
                DayPlan plan = mapper.plan(latest.getBusinessDate());
                change = audit.source(planVersions.version(plan.getId(), 1).getOperationId());
            }
            latestAiRevisionAt = JsonNullable.of(ai == null ? null : at(ai.createdAt()));
        }
        DraftChanged details = new DraftChanged(
            id,
            requested == null ? null : DraftChanged.RequestedDraftStatusEnum.valueOf(requested.getStatus()),
            current == null ? null : text(current.getId()),
            current == null ? null : current.getVersion(),
            change,
            latestAiRevisionAt);
        return new BusinessException(HttpStatus.CONFLICT, DRAFT_CHANGED, "草稿已变化，请重新审核",
            problem -> problem.setDraftChanged(details));
    }

    private void transitionDraft(Draft draft, String status, String reason, Instant now) {
        Draft patch = new Draft();
        patch.setId(draft.getId());
        patch.setVersion(draft.getVersion());
        patch.setUpdatedAt(now.toEpochMilli());
        if (status != null) {
            patch.setStatus(status);
            patch.setRejectedReason(reason);
            patch.setResolvedAt(now.toEpochMilli());
        }
        if (drafts.updateById(patch) != 1) {
            throw draftChanged(
                text(draft.getId()),
                drafts.selectById(draft.getId()),
                drafts.active(draft.getBusinessDate()));
        }
    }

    private Replay<DraftVO> saveDraftEdit(Draft draft, List<Item> items, WriteReceipt receipt, int status,
        Instant now) {
        Set<Long> taskIds = items.stream().map(Item::taskId).filter(Objects::nonNull).collect(Collectors.toSet());
        if (!taskQuery.referencesExist(taskIds)) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务不存在");
        }
        long operationId = receipt.operation(now);
        long revision = nextId();
        transitionDraft(draft, null, null, now);
        draftRevisions.insert(new DraftRevision(
            revision,
            draft.getId(),
            draft.getBusinessDate(),
            Math.toIntExact(draft.getVersion() + 2),
            null,
            null,
            null,
            null,
            operationId,
            now.toEpochMilli()));
        insertDraftItems(revision, draft.getBusinessDate(), items);
        return receipt.save(
            status,
            DRAFT,
            draft.getId(),
            operationId,
            now,
            draftView(requiredDraft(draft.getId()), false));
    }

    /**
     * 只比较本次提交的字段，并为每个冲突找出实际引发变化的修订。
     */
    private void checkDraftFields(Draft draft, List<Revision> revisions, Item base, Item item, Item proposed,
        boolean time, boolean tag, boolean task, boolean delete) {
        if (item == null) {
            LastChange change = lastDraftChange(revisions, draftItemHistory(draft.getId(), base.planItemId()), null);
            throw fieldConflict(draft.getVersion(), List.of(conflictField("item", null, null, change, delete)), delete);
        }
        List<DraftItemField> submitted = new ArrayList<>(3);
        if (time) {
            submitted.add(DraftItemField.TIME_RANGE);
        }
        if (task) {
            submitted.add(DraftItemField.TASK);
        }
        if (tag) {
            submitted.add(DraftItemField.ACTIVITY_TAG);
        }
        List<DraftItemField> changed = submitted.stream()
            .filter(field -> !Objects.equals(diffField(item, field), diffField(base, field))).toList();
        if (changed.isEmpty()) {
            return;
        }
        Map<Long, Item> snapshots = draftItemHistory(draft.getId(), item.planItemId());
        Map<Long, PlanTaskFacts> tasks = changed.contains(DraftItemField.TASK)
            ? currentPlanTaskFacts(proposed == null ? List.of(item) : List.of(item, proposed)) : Map.of();
        List<VersionConflictField> fields = changed.stream().map(field -> conflictField(
            switch (field) {
                case TIME_RANGE -> "timeRange";
                case TASK -> "task";
                case ACTIVITY_TAG -> "activityTag";
                default -> throw new IllegalStateException("无法提交草稿字段：" + field);
            },
            draftConflictValue(field, item, tasks), draftConflictValue(field, proposed, tasks),
            lastDraftChange(revisions, snapshots, field), delete)).toList();
        throw fieldConflict(draft.getVersion(), fields, delete);
    }

    private FieldValue draftConflictValue(DraftItemField field, Item item, Map<Long, PlanTaskFacts> tasks) {
        return switch (field) {
            case TIME_RANGE -> timeField(item);
            case TASK -> taskField(item, tasks);
            case ACTIVITY_TAG -> tagField(item);
            default -> throw new IllegalStateException("无法提交草稿字段：" + field);
        };
    }

    private static LastChange lastDraftChange(List<Revision> revisions, Map<Long, Item> snapshots,
        DraftItemField field) {
        Object after = diffField(snapshots.get(revisions.getLast().id()), field);
        for (int index = revisions.size() - 1; index > 0; index--) {
            Object before = diffField(snapshots.get(revisions.get(index - 1).id()), field);
            if (ObjectUtil.notEqual(before, after)) {
                return source(revisions.get(index));
            }
        }
        return source(revisions.getFirst());
    }

    private Map<Long, List<Item>> draftSnapshots(List<Long> draft, int from) {
        return groupSnapshots(mapper.snapshots(draft, from, null));
    }

    private static Map<Long, List<Item>> groupSnapshots(List<ItemSnapshot> rows) {
        return rows.stream()
            .collect(Collectors.groupingBy(ItemSnapshot::revisionId,
                Collectors.mapping(ItemSnapshot::item, Collectors.toList())));
    }

    private Map<Long, Item> draftItemHistory(long draftId, long itemId) {
        return mapper.snapshots(List.of(draftId), 1, itemId).stream()
            .collect(Collectors.toMap(ItemSnapshot::revisionId, ItemSnapshot::item));
    }

    private static void checkKnownPlanVersion(DayPlan plan, Long base) {
        if (base != null && base > plan.getVersion()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "计划版本不存在");
        }
    }

    private FieldValue tagField(Item item) {
        if (item == null) {
            return null;
        }
        com.planloom.schedule.model.vo.ActivityTagRefVO tag = schedule.tagRef(text(item.activityTagId()));
        return FieldValue.reference(new PreviewRefVO(RefTargetType.ACTIVITY_TAG,
            tag.activityTagId(), tag.name(), false));
    }

    private static FieldValue taskField(Item item, Map<Long, PlanTaskFacts> facts) {
        if (item == null || item.taskId() == null) {
            return null;
        }
        TaskRefVO task = taskRef(item, facts);
        return FieldValue.reference(new PreviewRefVO(RefTargetType.TASK, task.taskId(), task.name(), false));
    }

    private static FieldValue timeField(Item item) {
        return item == null ? null : FieldValue.timeRange(range(item));
    }

    private static VersionConflictField conflictField(String field, FieldValue actual, FieldValue proposed,
        LastChange change, boolean delete) {
        return delete ? VersionConflictField.deletion(field, actual, change)
            : VersionConflictField.modification(field, actual, proposed, change);
    }

    private static BusinessException fieldConflict(long version, List<VersionConflictField> fields, boolean delete) {
        return VersionConflict.failure("提交的字段已被修改", version,
            delete ? VersionConflict.OperationEnum.DELETE : VersionConflict.OperationEnum.MODIFY, fields);
    }

    private List<SchedulingConflictVO> conflicts(List<Item> items, EffectiveScheduleDayVO scheduleDay,
        boolean automaticDraft) {
        return conflicts(items, scheduleDay, lookupTags(items), currentPlanTaskFacts(items),
            planningFacts(items, scheduleDay.businessDate()), automaticDraft);
    }

    private List<SchedulingConflictVO> conflicts(List<Item> items, EffectiveScheduleDayVO scheduleDay,
        Map<Long, ActivityTagVO> tags, Map<Long, PlanTaskFacts> taskFacts,
        Map<ReviewRoundKey, PlanningRoundFacts> reviews, boolean automaticDraft) {
        return conflicts(items, scheduleDay, tags, taskFacts, reviews, automaticDraft, false);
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
            List<EffectiveSlotVO> slots = scheduleSlots(item, scheduleDay);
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
                result.add(capacityConflict(item, scheduleDay.configured()));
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
                result.add(capacityConflict(item, scheduleDay.configured()));
            }
        }
        if (!unconfiguredTasks.isEmpty()) {
            int totalMinutes = unconfiguredTasks.stream().mapToInt(DayPlanServiceImpl::minutes).sum();
            List<String> ids = unconfiguredTasks.stream().map(item -> text(item.planItemId())).toList();
            result.add(new SchedulingConflictVO(at(unconfiguredTasks.getFirst().startAt()),
                new CapacityConflictDetailVO(null, true, totalMinutes), null, ids,
                SchedulingConflictType.CAPACITY_EXCEEDED));
        }
        result.addAll(breakConflicts(sorted));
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
                if (item.endAt() > cursor) {
                    if (cursor < item.startAt()) {
                        free.add(new FreeSlotVO(at(cursor), at(item.startAt()), tag));
                    }
                    cursor = item.endAt();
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
        for (EffectiveSlotVO slot : slots) {
            long start = millis(slot.timeRange().startAt());
            long end = millis(slot.timeRange().endAt());
            if (end <= cursor) {
                continue;
            }
            boolean matches = slot.activityTag() == null ? !requiresAssignedSlot
                : tagId.equals(slot.activityTag().activityTagId());
            if (start > cursor || !matches) {
                return false;
            }
            cursor = end;
            if (cursor >= endAt) {
                return true;
            }
        }
        return false;
    }

    private static boolean overlaps(Item item, EffectiveSlotVO slot) {
        return item.startAt() < millis(slot.timeRange().endAt()) && item.endAt() > millis(slot.timeRange().startAt());
    }

    private List<EffectiveSlotVO> scheduleSlots(Item item, EffectiveScheduleDayVO day) {
        if (item.endAt() <= millis(day.endAt())) {
            return day.slots();
        }
        // 跨日计划项按开始日归属，容量和固定占用检查均覆盖到实际结束时刻。
        List<EffectiveSlotVO> slots = new ArrayList<>(day.slots());
        do {
            day = schedule.effectiveDay(day.businessDate().plusDays(1));
            slots.addAll(day.slots());
        } while (item.endAt() > millis(day.endAt()));
        return slots;
    }

    private static List<SchedulingConflictVO> fixedOverlaps(Item item, List<EffectiveSlotVO> slots) {
        return slots.stream().filter(EffectiveSlotVO::fixedOccupied).filter(slot -> overlaps(item, slot))
            .map(slot -> occupationConflict(item, slot, SchedulingConflictType.FIXED_OCCUPATION)).toList();
    }

    private void rejectFixedOverlaps(List<Item> items, EffectiveScheduleDayVO effective) {
        List<SchedulingConflictVO> conflicts =
            items.stream().flatMap(item -> fixedOverlaps(item, scheduleSlots(item, effective)).stream())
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

    private static SchedulingConflictVO capacityConflict(Item item, boolean configured) {
        CapacityConflictDetailVO capacity =
            new CapacityConflictDetailVO(configured ? 0 : null, !configured, minutes(item));
        return new SchedulingConflictVO(at(item.startAt()), capacity, null, List.of(text(item.planItemId())),
            SchedulingConflictType.CAPACITY_EXCEEDED);
    }

    private List<SchedulingConflictVO> breakConflicts(List<Item> sorted) {
        List<Item> taskItems = sorted.stream().filter(DayPlanServiceImpl::taskCategory).toList();
        if (taskItems.isEmpty()) {
            return List.of();
        }
        int required = schedule.restMinutes();
        List<SchedulingConflictVO> conflicts = new ArrayList<>();
        for (int index = 1; index < taskItems.size(); index++) {
            Item left = taskItems.get(index - 1);
            Item right = taskItems.get(index);
            long gapMillis = right.startAt() - left.endAt();
            if (gapMillis >= 0 && gapMillis < Duration.ofMinutes(required).toMillis()) {
                MissingBreakConflictDetailVO detail =
                    new MissingBreakConflictDetailVO(Duration.ofMillis(gapMillis).toMinutes(), required);
                conflicts.add(new SchedulingConflictVO(at(right.startAt()), null, null,
                    List.of(text(left.planItemId()), text(right.planItemId())), SchedulingConflictType.MISSING_BREAK,
                    null, null, detail));
            }
        }
        return conflicts;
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
        return facts == null ? null : facts.reference();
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

    private Item checkedNewItem(LocalDate date, long id, PlanItemKind kind, String tag, TimeRangeDTO range,
        Long taskId, ReviewRoundKey review, EffectiveScheduleDayVO effective) {
        Item item = newItem(id, availableTag(tag, kind), range, null, days.day(date), kind, taskId, review);
        rejectFixedOverlaps(List.of(item), effective);
        rejectUnmetDependencies(item);
        return item;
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
            review);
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

    private static CapacitySnapshotVO capacity(Revision revision) {
        Integer allocatable = revision.capacityAllocatableMinutes();
        Integer scheduled = revision.capacityScheduledMinutes();
        return new CapacitySnapshotVO(allocatable,
            allocatable == null ? null : allocatable - scheduled,
            scheduled,
            CapacityStatus.valueOf(revision.capacityStatus()));
    }

    private static Revision latestAi(List<Revision> revisions) {
        return revisions.reversed().stream().filter(revision -> revision.channel().equals("MCP")).findFirst()
            .orElse(null);
    }

    private static LastChange source(Revision revision) {
        return new LastChange(
            at(revision.createdAt()), OperationChannel.valueOf(revision.channel()), revision.clientLabel());
    }

    private static Revision baseRevision(List<Revision> revisions, long basedOn) {
        if (basedOn >= revisions.size()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "草稿版本不存在");
        }
        return revisions.get(Math.toIntExact(basedOn));
    }

    private List<Item> currentDraftItems(long draft) {
        return draftItems(draftRevisions.latest(draft).getId());
    }

    private List<Item> draftItems(long revision) {
        return draftRows.selectList(Wrappers.<DraftRevisionItem>query()
            .eq("draft_revision_id", revision)
            .orderByAsc("start_at", "plan_item_id")).stream()
            .map(row -> snapshotItem(row, row.getAiReason()))
            .toList();
    }

    private Map<Long, List<Item>> versionItems(Set<Long> versions) {
        return versions.isEmpty() ? Map.of() : groupSnapshots(mapper.versionSnapshots(versions));
    }

    private static Item snapshotItem(BasePlanItemSnapshot row, String aiReason) {
        ReviewRoundKey review = row.getReviewSequenceId() == null ? null
            : new ReviewRoundKey(row.getReviewSequenceId(), row.getReviewRound());
        return new Item(row.getPlanItemId(), row.getActivityTagId(), row.getStartAt(), row.getEndAt(),
            row.getLifeTitle(), aiReason, PlanItemKind.valueOf(row.getKind()), row.getTaskId(), review);
    }

    private void insertDraftItems(long revision, String date, List<Item> items) {
        draftRows.insert(items.stream().map(item -> {
            DraftRevisionItem row = new DraftRevisionItem();
            row.setDraftRevisionId(revision);
            row.setAiReason(item.aiReason());
            writeSnapshot(row, date, item);
            return row;
        }).toList());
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

    private Draft requiredDraft(long id) {
        Draft draft = drafts.selectById(id);
        if (draft == null) {
            throw notFound();
        }
        return draft;
    }

    private DraftRecordVO draftRecord(Draft draft) {
        return new DraftRecordVO(
            LocalDate.parse(draft.getBusinessDate()),
            at(draft.getCreatedAt()),
            text(draft.getId()),
            draft.getVersion(),
            DraftStatus.ACTIVE.name().equals(draft.getStatus()) && expired(draft),
            draft.getRejectedReason(),
            draft.getResolvedAt() == null ? null : at(draft.getResolvedAt()),
            DraftStatus.valueOf(draft.getStatus()));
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
        return requireCurrentItem(items.stream().filter(item -> item.planItemId() == id).findFirst().orElse(null));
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
        versionRows.insert(items.stream().map(item -> {
            PlanVersionItem row = new PlanVersionItem();
            row.setPlanVersionId(version);
            row.setAiReason(item.aiReason());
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
