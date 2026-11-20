package com.planloom.dayplan.service.impl;

import cn.hutool.core.util.NumberUtil;
import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DraftChanged;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.FieldValueType;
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
import com.planloom.dayplan.mapper.DraftMapper;
import com.planloom.dayplan.mapper.DraftRevisionItemMapper;
import com.planloom.dayplan.mapper.DraftRevisionMapper;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.mapper.PlanVersionItemMapper;
import com.planloom.dayplan.mapper.PlanVersionMapper;
import com.planloom.dayplan.model.dto.CreateDraftItemDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PublishDraftDTO;
import com.planloom.dayplan.model.dto.RejectDraftDTO;
import com.planloom.dayplan.model.dto.ReplaceDraftDTO;
import com.planloom.dayplan.model.dto.ReplaceDraftItemDTO;
import com.planloom.dayplan.model.dto.UpdateDraftItemDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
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
import com.planloom.dayplan.model.vo.AiRationaleVO;
import com.planloom.dayplan.model.vo.AiRevisionSummaryVO;
import com.planloom.dayplan.model.vo.CapacityConflictDetailVO;
import com.planloom.dayplan.model.vo.CapacitySnapshotVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.DraftAdjudicationVO;
import com.planloom.dayplan.model.vo.DraftBlockedActionVO;
import com.planloom.dayplan.model.vo.DraftDiffSummaryVO;
import com.planloom.dayplan.model.vo.DraftHistoryPageVO;
import com.planloom.dayplan.model.vo.DraftHistoryVO;
import com.planloom.dayplan.model.vo.DraftItemChangeVO;
import com.planloom.dayplan.model.vo.DraftItemVO;
import com.planloom.dayplan.model.vo.DraftRecordVO;
import com.planloom.dayplan.model.vo.DraftRevisionItemVO;
import com.planloom.dayplan.model.vo.DraftRevisionVO;
import com.planloom.dayplan.model.vo.DraftSummaryVO;
import com.planloom.dayplan.model.vo.DraftVO;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.OccupationConflictDetailVO;
import com.planloom.dayplan.model.vo.PlanItemBlockedActionVO;
import com.planloom.dayplan.model.vo.PlanItemHintsVO;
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
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_UNAVAILABLE;
import static com.planloom.common.exception.ProblemCode.DATE_NOT_OPEN;
import static com.planloom.common.exception.ProblemCode.DRAFT_CHANGED;
import static com.planloom.common.exception.ProblemCode.DRAFT_EXPIRED;
import static com.planloom.common.exception.ProblemCode.INVALID_LOCAL_TIME;
import static com.planloom.common.exception.ProblemCode.NOT_FOUND;
import static com.planloom.common.exception.ProblemCode.NO_FORMAL_PLAN;
import static com.planloom.common.exception.ProblemCode.PLAN_ALREADY_PUBLISHED;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_HAS_EXECUTION_FACTS;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_NOT_IN_CURRENT_PLAN;
import static com.planloom.common.exception.ProblemCode.PLAN_LAYER_FROZEN;
import static com.planloom.common.exception.ProblemCode.REFERENCE_INVALID;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_NOT_CONFIGURED;
import static com.planloom.common.exception.ProblemCode.SCHEDULING_CONFLICTS;
import static com.planloom.common.exception.ProblemCode.SCHEDULING_CONFLICTS_UNRESOLVED;
import static com.planloom.common.exception.ProblemCode.START_OUTSIDE_BUSINESS_DATE;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static com.planloom.common.exception.ProblemCode.VERSION_CONFLICT;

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
    private final Clock clock;
    private final IdentifierGenerator identifiers;

    @Override
    public DayPlanVO dayPlan(LocalDate date, boolean mcp) {
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        BusinessDayVO day = days.businessDay(date);
        DayPlan plan = mapper.plan(date.toString());
        List<Item> items = plan == null ? List.<Item>of() : currentItems(plan);
        Map<Long, ActivityTagVO> activityTags = lookupTags(items);
        Function<Long, ActivityTagRefVO> tags = references(activityTags);
        List<SchedulingConflictVO> conflicts = conflicts(items, effective, activityTags);
        Map<Long, PlanItemExecutionVO> states =
            execution.planItemExecutions(items.stream().collect(Collectors.toMap(Item::planItemId, Item::lifeTitle)));
        List<DayPlanItemVO> views = items.stream().map(item -> planItem(
            plan,
            item,
            day,
            conflicts,
            tags,
            states.get(item.planItemId()),
            mcp)).toList();
        EnumMap<ExecutionStatus, Integer> counts = new EnumMap<>(ExecutionStatus.class);
        views.forEach(item -> counts.merge(item.execution().status(), 1, Integer::sum));
        ExecutionStatusCountsVO status = new ExecutionStatusCountsVO(
            counts.getOrDefault(ExecutionStatus.COMPLETED, 0),
            counts.getOrDefault(ExecutionStatus.IN_PROGRESS, 0),
            counts.getOrDefault(ExecutionStatus.INCOMPLETE, 0),
            views.size(),
            counts.getOrDefault(ExecutionStatus.NOT_STARTED, 0),
            views.size());
        List<DayAction> dayActions = mcp ? List.of() : day.allowedActions();
        List<DayBlockedActionVO> dayBlocked = mcp ? List.of() : day.blockedActions();
        if (!mcp && plan != null && !day.planLayerFrozen() && !dayActions.contains(DayAction.CREATE_PLAN_ITEM)) {
            dayActions = new ArrayList<>(dayActions);
            dayActions.add(DayAction.CREATE_PLAN_ITEM);
            dayBlocked = dayBlocked.stream().filter(action -> action.action() != DayAction.CREATE_PLAN_ITEM).toList();
        }
        BusinessDayVO responseDay = new BusinessDayVO(dayActions, dayBlocked, day.businessDate(), day.endAt(),
            day.planLayerFrozen(), day.relation(), effective.configured(), day.startAt(), day.zoneId());
        List<ScheduleTrackSegmentVO> track = effective.slots().stream()
            .map(slot -> new ScheduleTrackSegmentVO(slot.activityName(), slot.activityTag(), slot.fixedOccupied(),
                slot.timeRange()))
            .toList();
        List<UnplannedActivityVO> unplannedActivities = execution.unplannedActivities(date, days.today(), mcp);
        FormalPlanSummaryVO formalPlan = plan == null ? null : summary(plan, items.size());
        DraftSummaryVO draftSummary = null;
        Draft draft = drafts.active(date.toString());
        if (draft != null) {
            DraftVO draftView = draftView(draft, effective, mcp);
            draftSummary = new DraftSummaryVO(draftView.draftId(), draft.getVersion(), draftView.expired(),
                draftView.items().size(), draftView.latestAiRevision(), draftView.schedulingConflicts().size());
        }
        return new DayPlanVO(responseDay, draftSummary, formalPlan, views, execution.runningTimer().orElse(null),
            track, status, unplannedActivities);
    }

    @Override
    public DayPlanItemVO item(long id) {
        DayPlan plan = itemPlan(id);
        List<Item> items = currentItems(plan);
        Item item = requirePlanItem(items, id);
        LocalDate date = LocalDate.parse(plan.getBusinessDate());
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        Map<Long, ActivityTagVO> tags = lookupTags(items);
        return planItem(
            plan,
            item,
            days.businessDay(date),
            conflicts(items, effective, tags),
            references(tags),
            execution.planItemExecution(item.planItemId(), item.lifeTitle()),
            false);
    }

    @Override
    public DraftVO draft(LocalDate date, boolean mcp) {
        Draft draft = drafts.active(date.toString());
        return draft == null ? null : draftView(draft, schedule.effectiveDay(date), mcp);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DraftVO> replaceDraft(LocalDate date, String key, ReplaceDraftDTO request) {
        String operation = "replaceDraft";
        Replay<DraftVO> replay = audit.replay(
            key,
            operation,
            true,
            request,
            date,
            record -> draftView(requiredDraft(record.resourceId()), true));
        if (replay != null) {
            return replay;
        }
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
        List<Item> items = replacementDraftItems(current, request.items(), day, effective, now);
        List<SchedulingConflictVO> conflicts = conflicts(items, effective);
        if (!conflicts.isEmpty()) {
            throw conflicts(HttpStatus.UNPROCESSABLE_CONTENT, SCHEDULING_CONFLICTS, conflicts);
        }
        long operationId = audit.operation(operation, true, now);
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
            0,
            operationId,
            now.toEpochMilli()));
        items.forEach(item -> insertDraftItem(revision, date.toString(), item));
        return saved(
            key,
            operation,
            true,
            request,
            date,
            current == null ? 201 : 200,
            DRAFT,
            target,
            operationId,
            now,
            draftView(requiredDraft(target), effective, true));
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
        if (!request.unscheduledTasks().isEmpty()) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "当前版本仅支持生活计划项");
        }
        return current;
    }

    private List<Item> replacementDraftItems(
        Draft current,
        List<ReplaceDraftItemDTO> inputItems,
        Day day,
        EffectiveScheduleDayVO effective,
        Instant now) {
        Set<Long> known = current == null ? Set.of() : new HashSet<>(mapper.draftItemIdentities(current.getId()));
        Set<Long> submitted = new HashSet<>();
        Map<Long, Item> previous = current == null ? Map.of() : byId(currentDraftItems(current.getId()));
        List<Item> items = new ArrayList<>();
        Set<Long> tagIds = inputItems.stream().map(ReplaceDraftItemDTO::activityTagId)
            .filter(NumberUtil::isLong).map(Long::parseLong).collect(Collectors.toSet());
        Map<Long, ActivityTagVO> requestedTags = schedule.tags(tagIds);
        for (ReplaceDraftItemDTO input : inputItems) {
            requireLife(input.kind(), input.taskId(), input.review());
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
                availableTag(requestedTags.get(Long.valueOf(rawTag))),
                input.timeRange(),
                input.aiReason().orElse(null),
                day,
                effective);
            if (old != null && old.activityTagId() == proposed.activityTagId()) {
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
        String operation = "createDraftItem";
        Replay<DraftVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            draft,
            record -> draftView(requiredDraft(record.resourceId()), false));
        if (replay != null) {
            return replay;
        }
        Draft active = active(draft, null);
        if (request.baseDraftVersion() > active.getVersion()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "草稿版本不存在");
        }
        Instant now = clock.instant();
        requireLife(request.kind(), request.taskId(), request.review());
        LocalDate date = LocalDate.parse(active.getBusinessDate());
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        List<Item> items = new ArrayList<>(currentDraftItems(draft));
        items.add(newItem(
            newIdentity(date, now),
            availableTag(request.activityTagId()),
            request.timeRange(),
            null,
            days.day(date),
            effective));
        return saveDraftEdit(active, items, key, operation, request, draft, 201, now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DraftVO> updateDraftItem(long draft, long id, String key, UpdateDraftItemDTO request) {
        String operation = "updateDraftItem";
        List<Long> scope = List.of(draft, id);
        Replay<DraftVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            scope,
            record -> draftView(requiredDraft(record.resourceId()), false));
        if (replay != null) {
            return replay;
        }
        boolean hasLifeEdit = request.timeRange() != null || request.activityTagId() != null;
        if (request.taskId() != null || !hasLifeEdit) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "生活计划项仅可修改时段和活动标签");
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
        String title = tag == reference.activityTagId() ? reference.lifeTitle()
            : lifeTitle(availableTag(text(tag)), range, schedule.effectiveDay(date));
        Item proposed = new Item(
            id,
            tag,
            millis(range.startAt()),
            millis(range.endAt()),
            title,
            reference.aiReason());
        checkDraftFields(
            active,
            revisions,
            base,
            actual,
            proposed,
            request.timeRange() != null,
            request.activityTagId() != null,
            false);
        List<Item> changed = currentItems.stream().map(item -> item.planItemId() == id ? proposed : item).toList();
        return saveDraftEdit(active, changed, key, operation, request, scope, 200, clock.instant());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DraftVO> deleteDraftItem(long draft, long id, long basedOn, String key) {
        String operation = "deleteDraftItem";
        List<Long> scope = List.of(draft, id);
        Replay<DraftVO> replay = audit.replay(
            key,
            operation,
            false,
            basedOn,
            scope,
            record -> draftView(requiredDraft(record.resourceId()), false));
        if (replay != null) {
            return replay;
        }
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
            return saved(key, operation, false, basedOn, scope, 200, DRAFT, draft, op, now, draftView(active, false));
        }
        checkDraftFields(active, revisions, base, actual, null, true, true, true);
        List<Item> changed = currentItems.stream().filter(item -> item.planItemId() != id).toList();
        return saveDraftEdit(active, changed, key, operation, basedOn, scope, 200, now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<FormalPlanSummaryVO> publish(long id, String key, PublishDraftDTO request) {
        String operation = "publishDraft";
        Replay<FormalPlanSummaryVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            id,
            record -> summary(mapper.selectById(record.resourceId())));
        if (replay != null) {
            return replay;
        }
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
        List<SchedulingConflictVO> conflicts = conflicts(items, effective);
        if (!conflicts.isEmpty()) {
            throw conflicts(HttpStatus.CONFLICT, SCHEDULING_CONFLICTS_UNRESOLVED, conflicts);
        }
        Instant now = clock.instant();
        long operationId = audit.operation(operation, false, now);
        long planId = nextId();
        transitionDraft(draft, DraftStatus.PUBLISHED.name(), null, now);
        days.markPublished(LocalDate.parse(draft.getBusinessDate()), now);
        mapper.insert(new DayPlan(
            planId,
            draft.getBusinessDate(),
            revision.getId(),
            1,
            0L,
            now.toEpochMilli(),
            now.toEpochMilli()));
        appendPlanVersion(planId, draft.getBusinessDate(), 1, items, operationId, now);
        items.forEach(item -> execution.initialize(item.planItemId(), now));
        return saved(
            key,
            operation,
            false,
            request,
            id,
            201,
            PLAN,
            planId,
            operationId,
            now,
            summary(mapper.selectById(planId), items.size()));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DraftRecordVO> reject(long id, String key, RejectDraftDTO request) {
        String operation = "rejectDraft";
        Replay<DraftRecordVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            id,
            record -> draftRecord(requiredDraft(record.resourceId())));
        if (replay != null) {
            return replay;
        }
        if (!request.reason().isPresent()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "请提供拒绝理由或 null");
        }
        Draft draft = active(id, request.baseDraftVersion());
        Instant now = clock.instant();
        long operationId = audit.operation(operation, false, now);
        transitionDraft(draft, DraftStatus.REJECTED.name(), request.reason().orElse(null), now);
        return saved(
            key,
            operation,
            false,
            request,
            id,
            200,
            DRAFT,
            id,
            operationId,
            now,
            draftRecord(requiredDraft(id)));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DayPlanItemVO> createPlanItem(LocalDate date, String key, CreatePlanItemDTO request) {
        String operation = "createPlanItem";
        Replay<DayPlanItemVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            date,
            record -> item(record.resourceId()));
        if (replay != null) {
            return replay;
        }
        DayPlan plan = requireWritablePlan(mapper.plan(date.toString()));
        if (request.basePlanVersion() > plan.getVersion()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "计划版本不存在");
        }
        requireLife(request.kind(), request.taskId(), request.review());
        Instant now = clock.instant();
        long id = newIdentity(date, now);
        Item item = newItem(
            id,
            availableTag(request.activityTagId()),
            request.timeRange(),
            null,
            days.day(date),
            schedule.effectiveDay(date));
        List<Item> items = new ArrayList<>(currentItems(plan));
        items.add(item);
        long operationId = audit.operation(operation, false, now);
        advancePlan(plan, items, operationId, now);
        audit.revision(operationId, ITEM, id, plan.getVersion() + 1, "timeRange", null, range(item));
        execution.initialize(id, now);
        return saved(key, operation, false, request, date, 201, ITEM, id, operationId, now, item(id));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<DayPlanItemVO> updatePlanItem(long id, String key, UpdatePlanItemDTO request) {
        String operation = "updatePlanItem";
        Replay<DayPlanItemVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            id,
            record -> item(record.resourceId()));
        if (replay != null) {
            return replay;
        }
        DayPlan plan = requireWritablePlan(itemPlan(id));
        List<Item> items = currentItems(plan);
        Item old = requirePlanItem(items, id);
        TimeRange range = resolve(request.timeRange(), days.day(LocalDate.parse(plan.getBusinessDate())));
        Item changed = new Item(
            id,
            old.activityTagId(),
            millis(range.startAt()),
            millis(range.endAt()),
            old.lifeTitle(),
            old.aiReason());
        checkPlanFields(plan, id, request.basePlanVersion(), old, changed, false);
        Instant now = clock.instant();
        long operationId = audit.operation(operation, false, now);
        if (!old.equals(changed)) {
            advancePlan(
                plan,
                items.stream().map(item -> item.planItemId() == id ? changed : item).toList(),
                operationId,
                now);
            audit.revision(operationId, ITEM, id, plan.getVersion() + 1, "timeRange", range(old), range(changed));
        }
        return saved(key, operation, false, request, id, 200, ITEM, id, operationId, now, item(id));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<FormalPlanSummaryVO> deletePlanItem(long id, long base, String key) {
        String operation = "deletePlanItem";
        Replay<FormalPlanSummaryVO> replay = audit.replay(
            key,
            operation,
            false,
            base,
            id,
            record -> summary(mapper.selectById(record.resourceId())));
        if (replay != null) {
            return replay;
        }
        DayPlan plan = requireWritablePlan(itemPlan(id));
        List<Item> items = currentItems(plan);
        Item old = requirePlanItem(items, id);
        checkPlanFields(plan, id, base, old, null, true);
        List<ExecutionFact> facts = execution.facts(id);
        if (!facts.isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, PLAN_ITEM_HAS_EXECUTION_FACTS, "计划项已有执行事实",
                problem -> problem.setExecutionFacts(facts));
        }
        Instant now = clock.instant();
        long operationId = audit.operation(operation, false, now);
        advancePlan(plan, items.stream().filter(item -> item.planItemId() != id).toList(), operationId, now);
        return saved(
            key,
            operation,
            false,
            base,
            id,
            200,
            PLAN,
            plan.getId(),
            operationId,
            now,
            summary(mapper.selectById(plan.getId()), items.size() - 1));
    }

    @Override
    public DraftHistoryPageVO draftHistory(LocalDate date, DraftStatus status, String before, int limit) {
        String filter = status == null ? null : status.name();
        List<Draft> page = drafts.page(date.toString(), filter, cursor(before), limit + 1);
        List<Long> ids = page.stream().limit(limit).map(Draft::getId).toList();
        Map<Long, List<Item>> snapshots = ids.isEmpty() ? Map.of() : draftSnapshots(ids, 1);
        Function<Long, ActivityTagRefVO> tags =
            references(lookupTags(snapshots.values().stream().flatMap(List::stream).toList()));
        Map<Long, List<Revision>> revisionsByDraft = ids.isEmpty() ? Map.of() : mapper.revisions(ids).stream()
            .collect(Collectors.groupingBy(Revision::draftId));
        List<DraftHistoryVO> histories = page.stream().limit(limit).map(draft -> {
            List<DraftRevisionVO> revisions =
                revisionsByDraft.getOrDefault(draft.getId(), List.of()).reversed().stream().map(revision -> {
                    List<DraftRevisionItemVO> items = snapshots.getOrDefault(revision.id(), List.of()).stream()
                        .map(item -> new DraftRevisionItemVO(tags.apply(item.activityTagId()), item.aiReason(),
                            PlanItemKind.LIFE, text(item.planItemId()), range(item), item.lifeTitle()))
                        .toList();
                    DraftRevisionKind kind = OperationChannel.WEB.name().equals(revision.channel())
                        ? DraftRevisionKind.WEB_EDIT
                        : revision.revisionNo() == 1 ? DraftRevisionKind.AI_GENERATED : DraftRevisionKind.AI_UPDATED;
                    return new DraftRevisionVO(revision.aiSummary(),
                        revision.capacityStatus() == null ? null : capacity(revision),
                        source(revision), items, kind, text(revision.id()), revision.revisionNo(), List.of());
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
        Map<Long, List<Item>> snapshots = versionItems(versionIds, plan.getPublishedDraftRevisionId());
        Map<Long, Item> current = byId(snapshots.getOrDefault(currentVersion.getId(), List.of()));
        Function<Long, ActivityTagRefVO> tags =
            references(lookupTags(snapshots.values().stream().flatMap(List::stream).toList()));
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
            PlanVersionDraftOriginVO draftOrigin = null;
            if (first) {
                DayPlanMapper.DraftOrigin origin = mapper.draftOrigin(plan.getPublishedDraftRevisionId());
                draftOrigin = new PlanVersionDraftOriginVO(origin.aiGenerated(), origin.webEditedBeforePublish());
            }
            List<PlanVersionItemVO> versionItems = items.stream().map(item -> new PlanVersionItemVO(
                tags.apply(item.activityTagId()), PlanItemKind.LIFE, text(item.planItemId()), range(item),
                item.lifeTitle())).toList();
            history.add(new PlanVersionVO(sources.get(version.getOperationId()),
                first ? List.of() : planChanges(prior, items, current), draftOrigin, isCurrent, isCurrent && frozen,
                items.size(), versionItems,
                first ? PlanVersionOrigin.PUBLISHED_FROM_DRAFT : PlanVersionOrigin.PLAN_EDIT,
                number));
        }
        String next = page.size() > limit ? cursor(page.get(limit - 1).getVersionNo()) : null;
        return new PlanVersionPageVO(history, next, plan.getCurrentVersionNo());
    }

    private static List<PlanVersionChangeVO> planChanges(List<Item> previous, List<Item> later,
        Map<Long, Item> current) {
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
                current.containsKey(id), kind, text(id), reference.lifeTitle()));
        }
        return changes;
    }

    private DraftVO draftView(Draft draft, boolean mcp) {
        return draftView(draft, schedule.effectiveDay(LocalDate.parse(draft.getBusinessDate())), mcp);
    }

    private DraftVO draftView(Draft draft, EffectiveScheduleDayVO effective, boolean mcp) {
        List<Revision> recent = mapper.recentRevisions(draft.getId());
        Revision latest = recent.getLast();
        List<Item> items = draftItems(latest.id());
        Map<Long, ActivityTagVO> activityTags = lookupTags(items);
        List<SchedulingConflictVO> conflicts = conflicts(items, effective, activityTags);
        boolean active = DraftStatus.ACTIVE.name().equals(draft.getStatus());
        boolean expired = active && expired(draft);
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
            ai.capacityStatus() == null ? null : capacity(ai), aiSummary, ai.aiSummary(), List.of());
        DraftDiff diff = ai != null && ai.revisionNo() > 1
            ? draftDiff(draft.getId(), mapper.revisions(List.of(draft.getId())), ai.revisionNo() - 2,
                items, tags, itemActions)
            : null;
        List<DraftItemVO> views = diff == null
            ? items.stream().map(item -> draftItem(item, tags, itemActions, null, null)).toList()
            : diff.items();
        return new DraftVO(rationale, allowed, blocked, effective.businessDate(), diff == null ? null : diff.summary(),
            text(draft.getId()), draft.getVersion(), expired, views, aiSummary,
            diff == null ? null : diff.removed(), effective.configured(), conflicts);
    }

    private DraftDiff draftDiff(long draft, List<Revision> revisions, int input, List<Item> items,
        Function<Long, ActivityTagRefVO> tags, List<DraftItemAction> itemActions) {
        int beforeAi = input;
        while (beforeAi > 0 && OperationChannel.WEB.name().equals(revisions.get(beforeAi).channel())) {
            beforeAi--;
        }
        Map<Long, List<Item>> stored = draftSnapshots(List.of(draft), beforeAi + 1);
        List<Map<Long, Item>> history = revisions.subList(beforeAi, revisions.size()).stream()
            .map(revision -> byId(stored.getOrDefault(revision.id(), List.of()))).toList();
        int prior = input - beforeAi;
        List<Map<Long, Item>> snapshots = history.subList(prior, history.size());
        Map<Long, Item> initial = snapshots.getFirst();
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
                if (!range(old).equals(range(current))) {
                    moved++;
                    changes
                        .add(new DraftItemChangeVO(null, range(old), DraftItemField.TIME_RANGE, DraftChangeKind.MOVED,
                            diffSources(snapshots, revisions, input, id, DraftItemField.TIME_RANGE)));
                }
                if (old.activityTagId() != current.activityTagId()) {
                    changed++;
                    changes.add(new DraftItemChangeVO(baselineTags.apply(old.activityTagId()), null,
                        DraftItemField.ACTIVITY_TAG, DraftChangeKind.FIELD_CHANGED,
                        diffSources(snapshots, revisions, input, id, DraftItemField.ACTIVITY_TAG)));
                }
            }
            views.add(draftItem(current, tags, itemActions, changes, adjudications(history, prior, id)));
        }
        for (Item old : initial.values()) {
            if (!actual.containsKey(old.planItemId())) {
                DraftItemChangeVO change = new DraftItemChangeVO(null, null, null, DraftChangeKind.REMOVED,
                    diffSources(snapshots, revisions, input, old.planItemId(), null));
                removed.add(draftItem(old, baselineTags, List.of(), List.of(change), List.of()));
            }
        }
        return new DraftDiff(new DraftDiffSummaryVO(added, changed, moved, removed.size()), views, removed);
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
        for (DraftItemField field : List.of(DraftItemField.TIME_RANGE, DraftItemField.ACTIVITY_TAG)) {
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
        if (field == DraftItemField.TIME_RANGE) {
            return range(item);
        }
        if (field == DraftItemField.ACTIVITY_TAG) {
            return item.activityTagId();
        }
        return item.planItemId();
    }

    private static DraftItemVO draftItem(Item item, Function<Long, ActivityTagRefVO> tags,
        List<DraftItemAction> actions,
        List<DraftItemChangeVO> changes, List<DraftAdjudicationVO> adjudications) {
        return new DraftItemVO(tags.apply(item.activityTagId()), adjudications, item.aiReason(), actions, changes,
            PlanItemKind.LIFE, text(item.planItemId()), minutes(item), range(item), item.lifeTitle());
    }

    private DayPlanItemVO planItem(DayPlan plan, Item item, BusinessDayVO day, List<SchedulingConflictVO> conflicts,
        Function<Long, ActivityTagRefVO> tags, PlanItemExecutionVO state, boolean mcp) {
        Instant now = clock.instant();
        long elapsedMillis = 1_000L * Objects.requireNonNullElse(state.actualSeconds(), 0);
        Optional<ExecutionSegmentVO> running = state.segments().stream()
            .filter(segment -> segment.state() == SegmentState.RUNNING && !segment.voided()).findFirst();
        if (running.isPresent()) {
            elapsedMillis += Math.max(0, Duration.between(running.get().startedAt().toInstant(), now).toMillis());
        }
        PlanItemHintsVO hints =
            new PlanItemHintsVO(elapsedMillis > item.endAt() - item.startAt(), now.toEpochMilli() >= item.startAt());
        ArrayList<PlanItemAction> allowed = new ArrayList<>();
        ArrayList<PlanItemBlockedActionVO> blocked = new ArrayList<>();
        if (!mcp) {
            allowed.add(PlanItemAction.EDIT_NOTE);
            if (day.planLayerFrozen()) {
                blocked.add(new PlanItemBlockedActionVO(PlanItemAction.EDIT_TIME_RANGE, null,
                    PlanItemBlockReason.PLAN_LAYER_FROZEN));
                blocked.add(
                    new PlanItemBlockedActionVO(PlanItemAction.DELETE, null, PlanItemBlockReason.PLAN_LAYER_FROZEN));
            } else {
                allowed.add(PlanItemAction.EDIT_TIME_RANGE);
                List<ExecutionFact> facts = executionFacts(state);
                if (facts.isEmpty()) {
                    allowed.add(PlanItemAction.DELETE);
                } else {
                    blocked.add(new PlanItemBlockedActionVO(PlanItemAction.DELETE, facts,
                        PlanItemBlockReason.HAS_EXECUTION_FACTS));
                }
            }
            if (day.relation() == DayRelation.FUTURE) {
                for (PlanItemAction action : List.of(
                    PlanItemAction.START_TIMER,
                    PlanItemAction.ADD_SEGMENT,
                    PlanItemAction.CHANGE_STATUS)) {
                    blocked.add(new PlanItemBlockedActionVO(action, null, PlanItemBlockReason.FUTURE_DATE_NOTE_ONLY));
                }
            } else {
                allowed.add(PlanItemAction.ADD_SEGMENT);
                allowed.add(PlanItemAction.CHANGE_STATUS);
                if (running.isPresent()) {
                    allowed.add(PlanItemAction.STOP_TIMER);
                } else if (day.relation() == DayRelation.TODAY) {
                    ExecutionStatus status = state.status();
                    if (status == ExecutionStatus.COMPLETED || status == ExecutionStatus.INCOMPLETE) {
                        blocked.add(new PlanItemBlockedActionVO(PlanItemAction.START_TIMER, null,
                            PlanItemBlockReason.EXECUTION_NOT_RESUMED));
                    } else {
                        allowed.add(PlanItemAction.START_TIMER);
                    }
                }
            }
        }
        List<SchedulingConflictVO> itemConflicts =
            conflicts.stream().filter(conflict -> conflict.planItemIds().contains(text(item.planItemId()))).toList();
        return new DayPlanItemVO(tags.apply(item.activityTagId()), item.aiReason(), allowed, blocked, state, hints,
            PlanItemKind.LIFE, text(item.planItemId()), plan.getVersion(), minutes(item), itemConflicts, range(item),
            item.lifeTitle());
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

    private <T> Replay<DraftVO> saveDraftEdit(Draft draft, List<Item> items, String key, String operation,
        T request, Object scope, int status, Instant now) {
        long operationId = audit.operation(operation, false, now);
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
        items.forEach(item -> insertDraftItem(revision, draft.getBusinessDate(), item));
        return saved(
            key,
            operation,
            false,
            request,
            scope,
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
        boolean time, boolean tag, boolean delete) {
        ArrayList<VersionConflictField> fields = new ArrayList<>();
        if (item == null) {
            fields.add(conflictField(
                "item",
                null,
                null,
                lastDraftChange(draft.getId(), revisions, base.planItemId(), null),
                delete));
        } else {
            if (time && !range(item).equals(range(base))) {
                fields.add(conflictField(
                    "timeRange",
                    timeField(item),
                    timeField(proposed),
                    lastDraftChange(draft.getId(), revisions, item.planItemId(), DraftItemField.TIME_RANGE),
                    delete));
            }
            if (tag && item.activityTagId() != base.activityTagId()) {
                fields.add(conflictField(
                    "activityTag",
                    tagField(item),
                    tagField(proposed),
                    lastDraftChange(draft.getId(), revisions, item.planItemId(), DraftItemField.ACTIVITY_TAG),
                    delete));
            }
        }
        if (!fields.isEmpty()) {
            throw fieldConflict(draft.getVersion(), fields, delete);
        }
    }

    private LastChange lastDraftChange(long draft, List<Revision> revisions, long id, DraftItemField field) {
        Map<Long, List<Item>> snapshots = draftSnapshots(List.of(draft), 1);
        Object after = diffField(snapshotItem(snapshots, revisions.getLast().id(), id), field);
        for (int index = revisions.size() - 1; index > 0; index--) {
            Object before = diffField(snapshotItem(snapshots, revisions.get(index - 1).id(), id), field);
            if (ObjectUtil.notEqual(before, after)) {
                return source(revisions.get(index));
            }
        }
        return source(revisions.getFirst());
    }

    private Map<Long, List<Item>> draftSnapshots(List<Long> draft, int from) {
        return mapper.snapshots(draft, from).stream()
            .collect(Collectors.groupingBy(DayPlanMapper.DraftSnapshot::revisionId,
                Collectors.mapping(DayPlanMapper.DraftSnapshot::item, Collectors.toList())));
    }

    private static Item snapshotItem(Map<Long, List<Item>> snapshots, long revision, long id) {
        return snapshots.getOrDefault(revision, List.of()).stream().filter(item -> item.planItemId() == id)
            .findFirst().orElse(null);
    }

    private void checkPlanFields(DayPlan plan, long id, long base, Item item, Item proposed, boolean delete) {
        if (base > plan.getVersion()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "计划版本不存在");
        }
        audit.source(ITEM, id, "timeRange", base).ifPresent(change -> {
            throw fieldConflict(
                plan.getVersion(),
                List.of(conflictField("timeRange", timeField(item), timeField(proposed), change, delete)),
                delete);
        });
    }

    private FieldValue tagField(Item item) {
        if (item == null) {
            return null;
        }
        com.planloom.schedule.model.vo.ActivityTagRefVO tag = schedule.tagRef(text(item.activityTagId()));
        return new FieldValue(FieldValueType.REFERENCE).setReference(new PreviewRefVO(RefTargetType.ACTIVITY_TAG,
            tag.activityTagId(), tag.name(), false));
    }

    private static FieldValue timeField(Item item) {
        return item == null ? null : new FieldValue(FieldValueType.TIME_RANGE).setTimeRange(range(item));
    }

    private static VersionConflictField conflictField(String field, FieldValue actual, FieldValue proposed,
        LastChange change, boolean delete) {
        return new VersionConflictField(
            field, actual, delete ? JsonNullable.undefined() : JsonNullable.of(proposed), change);
    }

    private static BusinessException fieldConflict(long version, List<VersionConflictField> fields, boolean delete) {
        VersionConflict details = new VersionConflict(
            version,
            delete ? VersionConflict.OperationEnum.DELETE : VersionConflict.OperationEnum.MODIFY,
            fields);
        return new BusinessException(HttpStatus.CONFLICT, VERSION_CONFLICT, "提交的字段已被修改",
            problem -> problem.setVersionConflict(details));
    }

    private List<SchedulingConflictVO> conflicts(List<Item> items, EffectiveScheduleDayVO scheduleDay) {
        return conflicts(items, scheduleDay, lookupTags(items));
    }

    private List<SchedulingConflictVO> conflicts(List<Item> items, EffectiveScheduleDayVO scheduleDay,
        Map<Long, ActivityTagVO> tags) {
        ArrayList<SchedulingConflictVO> result = new ArrayList<>();
        ArrayList<Item> active = new ArrayList<>();
        List<Item> sorted = items.stream().sorted(Comparator.comparingLong(Item::startAt)).toList();
        for (Item item : sorted) {
            active.removeIf(previous -> previous.endAt() <= item.startAt());
            for (Item previous : active) {
                result.add(new SchedulingConflictVO(at(item.startAt()), null, null,
                    List.of(text(previous.planItemId()), text(item.planItemId())),
                    SchedulingConflictType.TIME_OVERLAP));
            }
            active.add(item);
            ActivityTagVO tag = tags.get(item.activityTagId());
            boolean tagEligible = tag != null && tag.disabledAt() == null && tag.includeInPlan();
            if (scheduleDay.configured() && tagEligible && matchingSlot(
                scheduleDay,
                item.activityTagId(),
                range(item)) != null) {
                continue;
            }
            EffectiveSlotVO conflictingSlot = scheduleDay.slots().stream()
                .filter(slot -> !slot.activityTag().activityTagId().equals(text(item.activityTagId())))
                .filter(slot -> millis(slot.timeRange().endAt()) > item.startAt()
                    && millis(slot.timeRange().startAt()) < item.endAt())
                .filter(slot -> slot.fixedOccupied() || slot.activityTag().category() == ActivityTagCategory.LIFE)
                .findFirst().orElse(null);
            if (conflictingSlot != null) {
                SchedulingConflictType type = conflictingSlot.fixedOccupied() ? SchedulingConflictType.FIXED_OCCUPATION
                    : SchedulingConflictType.SLEEP_OR_FREE_TIME;
                OccupationConflictDetailVO occupation = new OccupationConflictDetailVO(conflictingSlot.activityName(),
                    conflictingSlot.activityTag(), conflictingSlot.timeRange());
                result.add(new SchedulingConflictVO(at(item.startAt()), null, occupation,
                    List.of(text(item.planItemId())), type));
            } else {
                CapacityConflictDetailVO capacity = new CapacityConflictDetailVO(scheduleDay.configured() ? 0 : null,
                    !scheduleDay.configured(), minutes(item));
                result.add(new SchedulingConflictVO(at(item.startAt()), capacity, null,
                    List.of(text(item.planItemId())), SchedulingConflictType.CAPACITY_EXCEEDED));
            }
        }
        return result;
    }

    private static BusinessException conflicts(HttpStatus status, ProblemCode code,
        List<SchedulingConflictVO> conflicts) {
        return new BusinessException(status, code, "安排仍有排程冲突", problem -> problem.setSchedulingConflicts(conflicts));
    }

    private static void requireLife(PlanItemKind kind, String task, ReviewRefDTO review) {
        if (kind != PlanItemKind.LIFE || task != null || review != null) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "当前版本仅支持不关联任务或复习的生活计划项");
        }
    }

    private Item newItem(long id, ActivityTagVO tag, TimeRangeDTO input, String aiReason, Day day,
        EffectiveScheduleDayVO effective) {
        TimeRange range = resolve(input, day);
        return new Item(
            id,
            id(tag.activityTagId()),
            millis(range.startAt()),
            millis(range.endAt()),
            lifeTitle(tag, range, effective),
            aiReason);
    }

    private ActivityTagVO availableTag(String id) {
        ActivityTagVO tag;
        try {
            tag = schedule.tag(id);
        } catch (BusinessException problem) {
            if (problem.problem().getCode() == NOT_FOUND) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, ACTIVITY_TAG_UNAVAILABLE, "活动标签不可用于生活计划");
            }
            throw problem;
        }
        return availableTag(tag);
    }

    private static ActivityTagVO availableTag(ActivityTagVO tag) {
        if (tag == null || tag.category() != ActivityTagCategory.LIFE || !tag.includeInPlan()
            || tag.disabledAt() != null) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, ACTIVITY_TAG_UNAVAILABLE, "活动标签不可用于生活计划");
        }
        return tag;
    }

    private static String lifeTitle(ActivityTagVO tag, TimeRange range, EffectiveScheduleDayVO effective) {
        EffectiveSlotVO slot = matchingSlot(effective, id(tag.activityTagId()), range);
        return slot == null || slot.activityName() == null ? tag.name() : slot.activityName();
    }

    private static EffectiveSlotVO matchingSlot(EffectiveScheduleDayVO effective, long tag, TimeRange time) {
        Instant start = time.startAt().toInstant();
        Instant end = time.endAt().toInstant();
        return effective.slots().stream().filter(slot -> slot.activityTag().activityTagId().equals(text(tag)))
            .filter(slot -> !slot.timeRange().startAt().toInstant().isAfter(start)
                && !slot.timeRange().endAt().toInstant().isBefore(end))
            .findFirst().orElse(null);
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
            .map(row -> new Item(
                row.getPlanItemId(),
                row.getActivityTagId(),
                row.getStartAt(),
                row.getEndAt(),
                row.getLifeTitle(),
                row.getAiReason()))
            .toList();
    }

    private Map<Long, List<Item>> versionItems(Set<Long> versions, long publishedRevision) {
        List<PlanVersionItem> rows = versionRows.selectList(Wrappers.<PlanVersionItem>query()
            .in("plan_version_id", versions)
            .orderByAsc("start_at", "plan_item_id"));
        if (rows.isEmpty()) {
            return Map.of();
        }
        Set<Long> ids = rows.stream().map(PlanVersionItem::getPlanItemId).collect(Collectors.toSet());
        Map<Long, DraftRevisionItem> originals = draftRows.selectList(Wrappers.<DraftRevisionItem>query()
            .eq("draft_revision_id", publishedRevision)
            .in("plan_item_id", ids)).stream()
            .collect(Collectors.toMap(DraftRevisionItem::getPlanItemId, Function.identity()));
        Map<Long, List<Item>> result = HashMap.newHashMap(versions.size());
        for (PlanVersionItem row : rows) {
            // 发布后新增的正式条目没有草稿来源，仍保留在对应版本的时间顺序中。
            DraftRevisionItem original = originals.get(row.getPlanItemId());
            result.computeIfAbsent(row.getPlanVersionId(), ignored -> new ArrayList<>())
                .add(new Item(
                    row.getPlanItemId(),
                    row.getActivityTagId(),
                    row.getStartAt(),
                    row.getEndAt(),
                    row.getLifeTitle(),
                    original == null ? null : original.getAiReason()));
        }
        return result;
    }

    private void insertDraftItem(long version, String date, Item item) {
        DraftRevisionItem row = new DraftRevisionItem();
        row.setDraftRevisionId(version);
        row.setBusinessDate(date);
        row.setKind("LIFE");
        row.setPlanItemId(item.planItemId());
        row.setActivityTagId(item.activityTagId());
        row.setStartAt(item.startAt());
        row.setEndAt(item.endAt());
        row.setLifeTitle(item.lifeTitle());
        row.setAiReason(item.aiReason());
        draftRows.insert(row);
    }

    private void insertPlanItem(long version, String date, Item item) {
        PlanVersionItem row = new PlanVersionItem();
        row.setPlanVersionId(version);
        row.setBusinessDate(date);
        row.setKind("LIFE");
        row.setPlanItemId(item.planItemId());
        row.setActivityTagId(item.activityTagId());
        row.setStartAt(item.startAt());
        row.setEndAt(item.endAt());
        row.setLifeTitle(item.lifeTitle());
        versionRows.insert(row);
    }

    private List<Item> currentItems(DayPlan plan) {
        long version = planVersions.version(plan.getId(), plan.getCurrentVersionNo()).getId();
        return versionItems(Set.of(version), plan.getPublishedDraftRevisionId()).getOrDefault(version, List.of());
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

    private DayPlan itemPlan(long id) {
        PlanItem stored = planItems.selectById(id);
        if (stored == null) {
            throw notFound();
        }
        DayPlan plan = mapper.plan(stored.getBusinessDate());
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
        return items.stream().filter(item -> item.planItemId() == id).findFirst()
            .orElseThrow(() -> error(HttpStatus.CONFLICT, PLAN_ITEM_NOT_IN_CURRENT_PLAN, "计划项不在当前正式计划"));
    }

    private long newIdentity(LocalDate date, Instant now) {
        long id = nextId();
        planItems.insert(new PlanItem(id, date.toString(), now.toEpochMilli()));
        return id;
    }

    private void appendPlanVersion(long plan, String date, int number, List<Item> items, long operation, Instant now) {
        long version = nextId();
        planVersions.insert(new PlanVersion(version, plan, date, number, operation, now.toEpochMilli()));
        items.forEach(item -> insertPlanItem(version, date, item));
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
        return summary(plan, currentItems(plan).size());
    }

    private static FormalPlanSummaryVO summary(DayPlan plan, int count) {
        return new FormalPlanSummaryVO(
            LocalDate.parse(plan.getBusinessDate()),
            count,
            count,
            plan.getVersion(),
            at(plan.getPublishedAt()),
            plan.getCurrentVersionNo(),
            plan.getCurrentVersionNo());
    }

    private <T> Replay<T> saved(String key, String operation, boolean mcp, Object request, Object scope, int status,
        String type, long target, long operationId, Instant now, T body) {
        audit.record(key, operation, mcp, request, scope, status, type, target, operationId, now);
        return new Replay<>(status, body);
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

    private static long id(String raw) {
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException invalid) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "ID 超出有效范围");
        }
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
