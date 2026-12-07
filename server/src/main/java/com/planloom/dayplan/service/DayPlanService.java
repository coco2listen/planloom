package com.planloom.dayplan.service;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper.ReviewSequenceFacts;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.CreateDayPlanItemDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.PlanItemChangeDTO.AddPlanItemChangeDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.PlanItemChangeDTO.MovePlanItemChangeDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.PlanItemChangeDTO.RemovePlanItemChangeDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.UpdatePlanItemDTO;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemAction;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemBlockReason;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemKind;
import com.planloom.dayplan.model.enums.DayPlanEnums.SchedulingConflictType;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.CreateDayPlanVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DayPlanVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DependencyConflictDetailVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.TaskRefVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.FreeSlotVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.OccupationConflictDetailVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.PlanItemBlockedActionVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.PlanItemHintsVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.PlanItemChangeVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.ScheduleTrackSegmentVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.SchedulingConflictVO;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionFact;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentState;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionStatusCountsVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.PlanItemExecutionVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ReviewRefDTO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewRoundVO;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierPass;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.repetition.service.ReviewRoundQueryService.RoundDetails;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ScheduleEnums.ColorKey;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.EffectiveSlotVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.model.enums.SettingsEnums.DayAction;
import com.planloom.settings.model.enums.SettingsEnums.DayRelation;
import com.planloom.settings.model.vo.SettingsResponseVO.BusinessDayVO;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.PlanTaskFacts;
import com.planloom.task.service.TaskQueryService.TaskReferenceFacts;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.PredecessorVO;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_UNAVAILABLE;
import static com.planloom.common.exception.ProblemCode.DATE_NOT_OPEN;
import static com.planloom.common.exception.ProblemCode.INVALID_LOCAL_TIME;
import static com.planloom.common.exception.ProblemCode.NOT_FOUND;
import static com.planloom.common.exception.ProblemCode.NO_FORMAL_PLAN;
import static com.planloom.common.exception.ProblemCode.PLAN_ALREADY_PUBLISHED;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_HAS_EXECUTION_FACTS;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_TIME_RANGE_LOCKED;
import static com.planloom.common.exception.ProblemCode.PLAN_LAYER_FROZEN;
import static com.planloom.common.exception.ProblemCode.REFERENCE_INVALID;
import static com.planloom.common.exception.ProblemCode.SCHEDULING_CONFLICTS;
import static com.planloom.common.exception.ProblemCode.START_OUTSIDE_BUSINESS_DATE;
import static com.planloom.common.web.RecordIds.recordId;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DayPlanService {
    private final PlanItemMapper planItems;
    private final BusinessDayService days;
    private final ScheduleService schedule;
    private final ExecutionService execution;
    private final TaskQueryService taskQuery;
    private final ReviewPassLookupService reviewPasses;
    private final ReviewRoundQueryService reviewRounds;
    private final Clock clock;
    private final IdentifierGenerator identifiers;

    public DayPlanVO dayPlan(LocalDate date) {
        Instant now = clock.instant();
        return readDay(date, now, false).at(now);
    }

    public DayPlanVO readForReview(LocalDate date, Instant now) {
        return readDay(date, now, true);
    }

    private DayPlanVO readDay(LocalDate date, Instant now, boolean review) {
        EffectiveScheduleDayVO effective = review ? null : schedule.effectiveDay(date);
        BusinessDayVO day = effective == null ? days.businessDay(date, now)
            : days.businessDay(date, now, effective.configured());
        if (review && day.relation() == DayRelation.FUTURE) {
            return new DayPlanVO(day, null, List.of(), null, List.of(),
                new ExecutionStatusCountsVO(0, 0, 0, 0, 0, 0), List.of(), List.of(), List.of(), null, null);
        }
        Long published = planItems.publication(date.toString());
        List<PlanItem> items = published == null ? List.of() : currentItems(date);
        List<DayPlanItemVO> views = views(items, day, effective, now, review);
        EnumMap<ExecutionStatus, Integer> counts = new EnumMap<>(ExecutionStatus.class);
        views.forEach(item -> counts.merge(item.execution().status(), 1, Integer::sum));
        ExecutionStatusCountsVO status = new ExecutionStatusCountsVO(
            counts.getOrDefault(ExecutionStatus.COMPLETED, 0),
            counts.getOrDefault(ExecutionStatus.IN_PROGRESS, 0),
            counts.getOrDefault(ExecutionStatus.INCOMPLETE, 0),
            lifeCount(items),
            counts.getOrDefault(ExecutionStatus.NOT_STARTED, 0),
            views.size());
        List<UnplannedActivityVO> unplannedActivities = review ? execution.unplannedActivitiesForReview(date)
            : execution.unplannedActivities(date, days.currentDate(now));
        FormalPlanSummaryVO formalPlan = published == null ? null : summary(date, published, items);
        if (review) {
            return new DayPlanVO(day, formalPlan, views, null, List.of(), status, unplannedActivities, List.of(),
                List.of(), null, null);
        }

        List<DayAction> dayActions = new ArrayList<>(day.allowedActions());
        if (day.relation() != DayRelation.PAST) {
            dayActions.add(DayAction.ADJUST_SCHEDULE);
        }
        BusinessDayVO responseDay = new BusinessDayVO(dayActions, day.blockedActions(), day.businessDate(), day.endAt(),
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
            freeSlots(planItems.overlapping(millis(day.startAt()), millis(day.endAt())), effective),
            schedule.dayException(date, now), null);
    }

    public DayPlanItemVO item(long id) {
        return item(id, clock.instant());
    }

    public DayPlanItemVO item(long id, Instant now) {
        return itemView(requireItem(id), now);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public CreateDayPlanVO createDayPlan(LocalDate date, CreateDayPlanDTO request) {
        Instant now = clock.instant();
        if (date.isBefore(days.currentDate(now))) {
            throw error(HttpStatus.CONFLICT, DATE_NOT_OPEN, "过去业务日不可创建正式计划");
        }
        Day day = days.fix(date);
        if (day.published()) {
            throw error(HttpStatus.CONFLICT, PLAN_ALREADY_PUBLISHED, "正式计划已发布");
        }
        days.markPublished(date, now);
        for (CreateDayPlanItemDTO input : request.items()) {
            insert(day, input, now);
        }
        List<PlanItem> items = currentItems(date);
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        return new CreateDayPlanVO(summary(date, now.toEpochMilli(), items),
            views(items, days.businessDay(date, now, effective.configured()), effective, now, false));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public DayPlanItemVO createPlanItem(LocalDate date, CreatePlanItemDTO request) {
        Instant now = clock.instant();
        Day day = writableDay(date, now);
        return itemView(insert(day, new CreateDayPlanItemDTO(request.activityTagId(), request.aiReason(),
            request.kind(), request.review(), request.taskId(), request.timeRange(), request.workIntent()), now), now);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public DayPlanItemVO updatePlanItem(long id, UpdatePlanItemDTO request) {
        Instant now = clock.instant();
        return move(requireItem(id), request.timeRange(), now);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public FormalPlanSummaryVO deletePlanItem(long id) {
        return remove(requireItem(id), clock.instant());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public PlanItemChangeVO applyPlanItemChange(LocalDate date, PlanItemChangeDTO request) {
        Instant now = clock.instant();
        return switch (request) {
            case AddPlanItemChangeDTO add -> {
                PlanItem item = insert(writableDay(date, now), add.item(), now);
                yield new PlanItemChangeVO(date, text(item.getId()), itemView(item, now));
            }
            case MovePlanItemChangeDTO move -> new PlanItemChangeVO(date, move.planItemId(),
                move(requireItemOn(date, move.planItemId()), move.timeRange(), now));
            case RemovePlanItemChangeDTO remove -> {
                remove(requireItemOn(date, remove.planItemId()), now);
                yield new PlanItemChangeVO(date, remove.planItemId(), null);
            }
        };
    }

    private PlanItem requireItemOn(LocalDate date, String id) {
        PlanItem item = requireItem(recordId(id));
        if (!item.getBusinessDate().equals(date.toString())) {
            throw notFound();
        }
        return item;
    }

    private PlanItem requireItem(long id) {
        PlanItem item = planItems.selectById(id);
        if (item == null) {
            throw notFound();
        }
        return item;
    }

    private Day writableDay(LocalDate date, Instant now) {
        if (date.isBefore(days.currentDate(now))) {
            throw error(HttpStatus.CONFLICT, PLAN_LAYER_FROZEN, "过去业务日的计划不可调整");
        }
        Day day = days.day(date);
        if (!day.published()) {
            throw error(HttpStatus.CONFLICT, NO_FORMAL_PLAN, "正式计划尚未发布");
        }
        return day;
    }

    private DayPlanItemVO move(PlanItem item, TimeRangeDTO input, Instant now) {
        Day day = writableDay(LocalDate.parse(item.getBusinessDate()), now);
        TimeRange range = resolve(input, day);
        if (item.getStartAt() != millis(range.startAt()) || item.getEndAt() != millis(range.endAt())) {
            if (item.isTimeRangeLocked()) {
                throw error(HttpStatus.CONFLICT, PLAN_ITEM_TIME_RANGE_LOCKED, "计划项原定时间已锁定");
            }
            checkDependencies(item, taskFact(item.getTaskId()));
            item.setStartAt(millis(range.startAt()));
            item.setEndAt(millis(range.endAt()));
            planItems.update(null, Wrappers.<PlanItem>update().eq("id", item.getId())
                .set("start_at", item.getStartAt()).set("end_at", item.getEndAt())
                .set("updated_at", now.toEpochMilli()));
        }
        return itemView(item, now);
    }

    private FormalPlanSummaryVO remove(PlanItem item, Instant now) {
        LocalDate date = LocalDate.parse(item.getBusinessDate());
        writableDay(date, now);
        List<ExecutionFact> facts = executionFacts(
            execution.planItemExecution(item.getId(), itemTitle(item, taskName(taskFact(item.getTaskId()))), date));
        if (!facts.isEmpty() || reviewPasses.hasPlanItemPass(item.getId())) {
            throw new BusinessException(HttpStatus.CONFLICT, PLAN_ITEM_HAS_EXECUTION_FACTS, "计划项已有有效执行事实",
                problem -> problem.setExecutionFacts(facts));
        }
        execution.deleteVoidedPlanSegments(item.getId());
        planItems.deleteById(item.getId());
        return summary(date, planItems.publication(date.toString()), currentItems(date));
    }

    private PlanItem insert(Day day, CreateDayPlanItemDTO input, Instant now) {
        PlanItem item = new PlanItem();
        item.setId(identifiers.nextId(item).longValue());
        item.setBusinessDate(day.date().toString());
        item.setKind(input.kind());
        ActivityTagVO tag = availableTag(input.activityTagId(), input.kind());
        item.setActivityTagId(recordId(tag.activityTagId()));
        TimeRange range = resolve(input.timeRange(), day);
        item.setStartAt(millis(range.startAt()));
        item.setEndAt(millis(range.endAt()));
        item.setAiReason(input.aiReason().orElse(null));
        item.setWorkIntent(input.workIntent());
        item.setCreatedAt(now.toEpochMilli());
        item.setUpdatedAt(now.toEpochMilli());
        bindReference(item, input.taskId(), input.review(), tag);
        planItems.insert(item);
        return item;
    }

    private void bindReference(PlanItem item, String taskId, ReviewRefDTO review, ActivityTagVO tag) {
        if (item.getKind() == PlanItemKind.LIFE && taskId == null && review == null) {
            if (item.getWorkIntent() != null) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "生活计划不可设置任务安排意图");
            }
            item.setLifeTitle(tag.name());
            return;
        }
        if (item.getKind() == PlanItemKind.TASK && taskId != null && review == null) {
            long task = recordId(taskId);
            TaskReferenceFacts facts = taskFact(task);
            if (facts == null) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务不存在");
            }
            item.setTaskId(task);
            checkDependencies(item, facts);
            return;
        }
        if (item.getKind() == PlanItemKind.REVIEW && review != null) {
            long sequenceId = recordId(review.reviewSequenceId());
            ReviewSequenceFacts facts = reviewRounds.reference(sequenceId);
            if (matchesReview(facts, review.round(), taskId)) {
                item.setReviewSequenceId(sequenceId);
                item.setReviewRound(review.round());
                item.setTaskId(facts.taskId());
                return;
            }
        }
        throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "计划项类型与关联内容不匹配");
    }

    private static boolean matchesReview(ReviewSequenceFacts sequence, int round, String taskId) {
        if (sequence == null || sequence.taskId() == null || round > sequence.intervalDays().size()) {
            return false;
        }
        return taskId == null || Objects.equals(recordId(taskId), sequence.taskId());
    }

    private TaskReferenceFacts taskFact(Long taskId) {
        return taskId == null ? null : taskQuery.referenceFacts(Set.of(taskId)).get(taskId);
    }

    private void checkDependencies(PlanItem item, TaskReferenceFacts facts) {
        if (item.getKind() == PlanItemKind.TASK && facts != null) {
            List<SchedulingConflictVO> unmet = dependencyConflicts(item, facts);
            if (!unmet.isEmpty()) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, SCHEDULING_CONFLICTS,
                    "强制前置任务尚未完成", problem -> problem.setSchedulingConflicts(unmet));
            }
        }
    }

    private DayPlanItemVO itemView(PlanItem item, Instant now) {
        LocalDate date = LocalDate.parse(item.getBusinessDate());
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        return views(List.of(item), days.businessDay(date, now, effective.configured()), effective, now, false)
            .getFirst();
    }

    private List<DayPlanItemVO> views(List<PlanItem> items, BusinessDayVO day, EffectiveScheduleDayVO effective,
        Instant now, boolean reviewPage) {
        Map<Long, PlanTaskFacts> tasks = taskQuery.historicalPlanFacts(items.stream().map(PlanItem::getTaskId)
            .filter(Objects::nonNull).collect(Collectors.toSet()));
        Function<Long, ActivityTagRefVO> tags = references(lookupTags(items));
        Map<Long, PlanItemExecutionVO> states = execution.planItemExecutions(items.stream()
            .collect(Collectors.toMap(PlanItem::getId, item -> itemTitle(item, taskName(linkedTask(item, tasks))))),
            day.businessDate());
        Map<Long, CarrierPass> carried = reviewPasses.planItems(states.keySet());
        Map<ReviewRoundKey, RoundDetails> rounds = reviewRounds.rounds(items.stream().map(DayPlanService::roundKey)
            .filter(Objects::nonNull).collect(Collectors.toSet()), day.businessDate());
        return items.stream().map(item -> planItem(item, day, effective, tags, states.get(item.getId()),
            linkedTask(item, tasks), item.getReviewSequenceId() == null ? null : rounds.get(roundKey(item)),
            carried.get(item.getId()), now, reviewPage)).toList();
    }

    private static ReviewRoundKey roundKey(PlanItem item) {
        return item.getReviewSequenceId() == null ? null
            : new ReviewRoundKey(item.getReviewSequenceId(), item.getReviewRound());
    }

    private List<SchedulingConflictVO> warnings(PlanItem item, EffectiveScheduleDayVO effective) {
        if (effective == null) {
            return List.of();
        }
        List<SchedulingConflictVO> warnings = new ArrayList<>();
        for (PlanItem other : planItems.overlapping(item.getStartAt(), item.getEndAt())) {
            if (!Objects.equals(other.getId(), item.getId())) {
                warnings.add(timeOverlap(other, item));
            }
        }
        for (EffectiveSlotVO slot : scheduleSlotsUntil(effective, item.getEndAt())) {
            if (!overlaps(item, slot)) {
                continue;
            }
            if (slot.fixedOccupied()) {
                warnings.add(occupationConflict(item, slot, SchedulingConflictType.FIXED_OCCUPATION));
            } else if (slot.activityTag() != null && slot.activityTag().category() == ActivityTagCategory.LIFE
                && !slot.activityTag().activityTagId().equals(text(item.getActivityTagId()))) {
                warnings.add(occupationConflict(item, slot, SchedulingConflictType.SLEEP_OR_FREE_TIME));
            }
        }
        return warnings;
    }

    private List<PlanItem> currentItems(LocalDate date) {
        return planItems.selectList(Wrappers.<PlanItem>query().eq("business_date", date.toString())
            .orderByAsc("start_at", "id"));
    }

    private static FormalPlanSummaryVO summary(LocalDate date, long published, List<PlanItem> items) {
        return new FormalPlanSummaryVO(date, items.size(), lifeCount(items), at(published));
    }

    private static int lifeCount(List<PlanItem> items) {
        return (int)items.stream().filter(item -> item.getKind() == PlanItemKind.LIFE).count();
    }

    private static PlanTaskFacts linkedTask(PlanItem item, Map<Long, PlanTaskFacts> tasks) {
        return item.getTaskId() == null ? null : tasks.get(item.getTaskId());
    }

    private static String taskName(PlanTaskFacts task) {
        return task == null ? null : task.name();
    }

    private static String taskName(TaskReferenceFacts task) {
        return task == null ? null : task.name();
    }

    private static String itemTitle(PlanItem item, String taskName) {
        if (taskName != null) {
            return taskName;
        }
        return item.getKind() == PlanItemKind.LIFE ? item.getLifeTitle() : item.getTaskName();
    }

    private DayPlanItemVO planItem(PlanItem item, BusinessDayVO day, EffectiveScheduleDayVO effective,
        Function<Long, ActivityTagRefVO> tags, PlanItemExecutionVO state, PlanTaskFacts linked, RoundDetails round,
        CarrierPass carried, Instant now, boolean reviewPage) {
        TaskRefVO task =
            linked == null ? null : new TaskRefVO(text(item.getTaskId()), linked.name(), linked.goalPath());
        ReviewRoundVO review = round == null ? null : round.view();
        Optional<ExecutionSegmentVO> running = running(state);
        TimeRange timeRange = range(item);
        PlanItemHintsVO hints = hints(timeRange, state, running, now);
        boolean canStartTimer = !reviewPage && running.isEmpty();
        boolean canMarkInProgress = state.status() != ExecutionStatus.IN_PROGRESS;
        List<PredecessorVO> executionDependencies = item.getKind() == PlanItemKind.TASK && linked != null
            && (canStartTimer || canMarkInProgress) ? linked.unmetPredecessors() : List.of();
        PlanItemBlockReason startBlock =
            executionDependencies.isEmpty() ? null : PlanItemBlockReason.EXECUTION_DEPENDENCY_UNMET;
        ArrayList<PlanItemAction> allowed = new ArrayList<>();
        ArrayList<PlanItemBlockedActionVO> blocked = new ArrayList<>();
        if (item.getKind() == PlanItemKind.LIFE) {
            allowed.add(PlanItemAction.EDIT_NOTE);
        }
        planLayerActions(day, state, carried, item.isTimeRangeLocked(), allowed, blocked);
        executionActions(day, state.status(), running.isPresent(), startBlock, allowed, blocked);
        if (canMarkInProgress && startBlock != null) {
            blocked.add(new PlanItemBlockedActionVO(PlanItemAction.MARK_IN_PROGRESS, null, startBlock));
        }
        if (round != null && round.activeCurrent() && day.relation() != DayRelation.FUTURE) {
            allowed.add(PlanItemAction.CONFIRM_REVIEW_PASS);
        }
        if (carried == CarrierPass.CAN_UNDO) {
            allowed.add(PlanItemAction.UNDO_REVIEW_PASS);
        } else if (carried == CarrierPass.LATER_PASSED) {
            blocked.add(new PlanItemBlockedActionVO(PlanItemAction.UNDO_REVIEW_PASS, null,
                PlanItemBlockReason.LATER_ROUND_PASSED));
        }
        if (item.getKind() != PlanItemKind.LIFE) {
            allowed.add(PlanItemAction.EDIT_NOTE);
            if (day.relation() != DayRelation.FUTURE) {
                allowed.add(PlanItemAction.EDIT_EXECUTION);
                allowed.add(PlanItemAction.ADD_QUICK_FEEDBACK);
            }
            if (item.getKind() == PlanItemKind.TASK && linked != null && linked.completable()) {
                allowed.add(PlanItemAction.COMPLETE_WITH_TASK);
            }
        }
        if (reviewPage) {
            allowed.removeIf(DayPlanService::hiddenInReview);
            blocked.removeIf(action -> hiddenInReview(action.action()));
        }
        return new DayPlanItemVO(tags.apply(item.getActivityTagId()), item.getAiReason(), allowed, blocked, state,
            executionDependencies, hints,
            item.getKind(), text(item.getId()), minutes(item), warnings(item, effective), timeRange,
            topicTitle(itemTitle(item, taskName(linked)), review == null ? null : review.topic()),
            task, review, item.getWorkIntent());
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

    private static boolean hiddenInReview(PlanItemAction action) {
        return action == PlanItemAction.START_TIMER || action == PlanItemAction.EDIT_TIME_RANGE
            || action == PlanItemAction.DELETE;
    }

    private static void planLayerActions(BusinessDayVO day, PlanItemExecutionVO state,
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

    private static SchedulingConflictVO timeOverlap(PlanItem other, PlanItem item) {
        return new SchedulingConflictVO(at(Math.max(other.getStartAt(), item.getStartAt())), null, null,
            List.of(text(other.getId()), text(item.getId())), SchedulingConflictType.TIME_OVERLAP);
    }

    private static List<FreeSlotVO> freeSlots(List<PlanItem> items, EffectiveScheduleDayVO effective) {
        List<PlanItem> occupied = items.stream().sorted(Comparator.comparingLong(PlanItem::getStartAt)).toList();
        List<FreeSlotVO> free = new ArrayList<>();
        for (EffectiveSlotVO slot : effective.slots()) {
            ActivityTagRefVO tag = slot.activityTag();
            boolean lifeSlot = tag != null && tag.category() != ActivityTagCategory.TASK;
            if (slot.fixedOccupied() || lifeSlot) {
                continue;
            }
            long cursor = millis(slot.timeRange().startAt());
            long end = millis(slot.timeRange().endAt());
            for (PlanItem item : occupied) {
                if (item.getStartAt() >= end) {
                    break;
                }
                long occupiedEnd = item.getEndAt();
                if (occupiedEnd > cursor) {
                    if (cursor < item.getStartAt()) {
                        free.add(new FreeSlotVO(at(cursor), at(item.getStartAt()), tag));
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

    private static boolean overlaps(PlanItem item, EffectiveSlotVO slot) {
        return item.getStartAt() < millis(slot.timeRange().endAt())
            && item.getEndAt() > millis(slot.timeRange().startAt());
    }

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

    private static SchedulingConflictVO occupationConflict(PlanItem item, EffectiveSlotVO slot,
        SchedulingConflictType type) {
        OccupationConflictDetailVO occupation =
            new OccupationConflictDetailVO(slot.activityTag(), slot.timeRange());
        return new SchedulingConflictVO(at(item.getStartAt()), null, occupation, List.of(text(item.getId())), type);
    }

    private static List<SchedulingConflictVO> dependencyConflicts(PlanItem item, TaskReferenceFacts facts) {
        List<String> itemIds = List.of(text(item.getId()));
        OffsetDateTime start = at(item.getStartAt());
        return facts.unmetPredecessors().stream()
            .map(predecessor -> new SchedulingConflictVO(start, null, null, itemIds,
                SchedulingConflictType.DEPENDENCY_UNMET,
                new DependencyConflictDetailVO(predecessor.task().id(), predecessor.task().name(),
                    predecessor.cancelled()),
                null, null))
            .toList();
    }

    private static String topicTitle(String title, String topic) {
        return topic == null ? title : title + " · " + topic;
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

    private Map<Long, ActivityTagVO> lookupTags(java.util.Collection<PlanItem> items) {
        return schedule.tags(items.stream().map(PlanItem::getActivityTagId).collect(Collectors.toSet()));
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

    private static TimeRange range(PlanItem item) {
        return new TimeRange(at(item.getStartAt()), at(item.getEndAt()));
    }

    private static int minutes(PlanItem item) {
        return Math.toIntExact((item.getEndAt() - item.getStartAt()) / 60_000);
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
