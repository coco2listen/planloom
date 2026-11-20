package com.planloom.dayplan.service.impl;

import cn.hutool.core.util.NumberUtil;
import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.mapper.DayPlanMapper;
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
import com.planloom.dayplan.mapper.DayPlanMapper.Item;
import com.planloom.dayplan.mapper.DayPlanMapper.Revision;
import com.planloom.dayplan.mapper.DraftMapper;
import com.planloom.dayplan.mapper.DraftRevisionItemMapper;
import com.planloom.dayplan.mapper.DraftRevisionMapper;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.mapper.PlanVersionItemMapper;
import com.planloom.dayplan.mapper.PlanVersionMapper;
import com.planloom.dayplan.model.entity.DayPlan;
import com.planloom.dayplan.model.entity.Draft;
import com.planloom.dayplan.model.entity.DraftRevision;
import com.planloom.dayplan.model.entity.DraftRevisionItem;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.model.entity.PlanVersion;
import com.planloom.dayplan.model.entity.PlanVersionItem;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.execution.service.ExecutionService;
import com.planloom.generated.model.*;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ColorKey;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.EffectiveSlotVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.model.enums.DayRelation;
import com.planloom.settings.model.vo.BusinessDayVO;
import com.planloom.settings.service.BusinessDayService.Day;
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
import static com.planloom.common.exception.ProblemCode.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DayPlanServiceImpl implements DayPlanService {
    private static final String DRAFT = "DRAFT";
    private static final String PLAN = "DAY_PLAN";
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
        Map<Long, PlanItemExecutionVO> states = execution.planItemExecutions(items.stream().collect(Collectors.toMap(Item::planItemId, Item::lifeTitle)));
        List<DayPlanItemVO> views = items.stream().map(item -> planItem(
                plan,
                item,
                day,
                conflicts,
                tags,
                states.get(item.planItemId()),
                mcp)).toList();
        EnumMap<ExecutionStatus, Integer> counts = new EnumMap<>(ExecutionStatus.class);
        views.forEach(item -> counts.merge(item.getExecution().getStatus(), 1, Integer::sum));
        ExecutionStatusCountsVO status = new ExecutionStatusCountsVO(
                counts.getOrDefault(ExecutionStatus.NOT_STARTED, 0),
                counts.getOrDefault(ExecutionStatus.IN_PROGRESS, 0),
                counts.getOrDefault(ExecutionStatus.COMPLETED, 0),
                counts.getOrDefault(ExecutionStatus.INCOMPLETE, 0),
                views.size(),
                views.size());
        com.planloom.generated.model.BusinessDayVO responseDay = generatedBusinessDay(day, effective.configured());
        if (mcp) {
            responseDay.allowedActions(List.of()).blockedActions(List.of());
        } else if (plan != null && !responseDay.getPlanLayerFrozen()
                && !responseDay.getAllowedActions().contains(DayAction.CREATE_PLAN_ITEM)) {
            responseDay.addAllowedActionsItem(DayAction.CREATE_PLAN_ITEM);
            responseDay.blockedActions(responseDay.getBlockedActions().stream()
                    .filter(action -> action.getAction() != DayAction.CREATE_PLAN_ITEM).toList());
        }
        List<ScheduleTrackSegmentVO> track = effective.slots().stream().map(slot -> new ScheduleTrackSegmentVO()
                .activityTag(generatedTagReference(slot.activityTag())).timeRange(generatedTimeRange(slot.timeRange()))
                .activityName(slot.activityName()).fixedOccupation(slot.fixedOccupied())).toList();
        DayPlanVO view = new DayPlanVO(
                responseDay,
                track,
                views,
                execution.unplannedActivities(date, days.today(), mcp),
                status);
        if (plan != null) {
            view.formalPlan(summary(plan, items.size()));
        }
        Draft draft = drafts.active(date.toString());
        if (draft != null) {
            DraftVO draftView = draftView(draft, effective, mcp);
            view.draftSummary(new DraftSummaryVO()
                    .draftId(draftView.getDraftId()).draftVersion(draft.getVersion()).expired(draftView.getExpired())
                    .itemCount(draftView.getItems().size()).unresolvedConflictCount(draftView.getSchedulingConflicts().size())
                    .latestAiRevision(draftView.getLatestAiRevision()));
        }
        execution.runningTimer().ifPresent(view::runningTimer);
        return view;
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
    @Transactional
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
        if (ObjectUtil.notEqual(date, days.currentDate(now).plusDays(1))) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, DATE_NOT_OPEN, "只能为下一业务日期生成草稿");
        }
        if (mapper.plan(date.toString()) != null || days.day(date).published()) {
            throw error(HttpStatus.CONFLICT, PLAN_ALREADY_PUBLISHED, "该业务日期已有正式计划");
        }
        if (!request.getDraftId().isPresent() || !request.getBaseDraftVersion().isPresent() || !request.getAiSummary().isPresent()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "缺少草稿身份、版本或 AI 说明");
        }
        String draftId = request.getDraftId().orElse(null);
        Long version = request.getBaseDraftVersion().orElse(null);
        if ((draftId == null) != (version == null)) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "草稿身份与版本必须同时提供");
        }
        Draft current = drafts.active(date.toString());
        Draft requested = draftId == null ? null : drafts.selectById(id(draftId));
        if (draftId != null && (requested == null || !requested.getBusinessDate().equals(date.toString()))) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, REFERENCE_INVALID, "草稿身份与业务日期不匹配");
        }
        if ((current == null) != (draftId == null)
                || (current != null && (!text(current.getId()).equals(draftId) || !current.getVersion().equals(version)))) {
            throw draftChanged(draftId, requested, current);
        }
        if (!request.getUnscheduledTasks().isEmpty()) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, REFERENCE_INVALID, "当前版本仅支持生活计划项");
        }

        Day day = days.fix(date);
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        long target = current == null ? nextId() : current.getId();
        if (current == null) {
            drafts.insert(new Draft(
                    target,
                    date.toString(),
                    "ACTIVE",
                    null,
                    null,
                    0L,
                    now.toEpochMilli(),
                    now.toEpochMilli()));
        }
        Set<Long> known = current == null ? Set.of() : new HashSet<>(mapper.draftItemIdentities(target));
        Set<Long> submitted = new HashSet<>();
        Map<Long, Item> previous = current == null ? Map.of() : byId(currentDraftItems(target));
        List<Item> items = new ArrayList<>();
        Set<Long> tagIds = request.getItems().stream().map(ReplaceDraftItemDTO::getActivityTagId)
                .filter(NumberUtil::isLong).map(Long::parseLong).collect(Collectors.toSet());
        Map<Long, ActivityTagVO> requestedTags = schedule.tags(tagIds);
        for (ReplaceDraftItemDTO input : request.getItems()) {
            requireLife(input.getKind(), input.getTaskId(), input.getReview());
            if (!input.getAiReason().isPresent()) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "请提供安排理由或 null");
            }
            long itemId = input.getPlanItemId() == null ? newIdentity(date, now) : id(input.getPlanItemId());
            if (input.getPlanItemId() != null && (!known.contains(itemId) || !submitted.add(itemId))) {
                throw error(HttpStatus.UNPROCESSABLE_ENTITY, REFERENCE_INVALID, "计划项必须属于当前草稿且不可重复");
            }
            Item old = previous.get(itemId);
            String rawTag = input.getActivityTagId();
            if (!NumberUtil.isLong(rawTag)) {
                throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "对象标识无效");
            }
            Item proposed = newItem(
                    itemId,
                    availableTag(requestedTags.get(Long.valueOf(rawTag))),
                    input.getTimeRange(),
                    input.getAiReason().orElse(null),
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
        List<SchedulingConflictVO> conflicts = conflicts(items, effective);
        if (!conflicts.isEmpty()) {
            throw conflicts(HttpStatus.UNPROCESSABLE_ENTITY, SCHEDULING_CONFLICTS, conflicts);
        }
        long operationId = audit.operation(operation, true, now);
        CapacityStatus capacity = effective.configured() ? CapacityStatus.CONFIGURED : CapacityStatus.SCHEDULE_NOT_CONFIGURED;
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
                request.getAiSummary().orElse(null),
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

    @Override
    @Transactional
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
        if (request.getBaseDraftVersion() > active.getVersion()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "草稿版本不存在");
        }
        Instant now = clock.instant();
        requireLife(request.getKind(), request.getTaskId(), request.getReview());
        LocalDate date = LocalDate.parse(active.getBusinessDate());
        EffectiveScheduleDayVO effective = schedule.effectiveDay(date);
        List<Item> items = new ArrayList<>(currentDraftItems(draft));
        items.add(newItem(
                newIdentity(date, now),
                availableTag(request.getActivityTagId()),
                request.getTimeRange(),
                null,
                days.day(date),
                effective));
        return saveDraftEdit(active, items, key, operation, request, draft, 201, now);
    }

    @Override
    @Transactional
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
        if (request.getTaskId() != null || (request.getTimeRange() == null && request.getActivityTagId() == null)) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "生活计划项仅可修改时段和活动标签");
        }
        Draft active = active(draft, null);
        List<Revision> revisions = mapper.revisions(List.of(draft));
        List<Item> currentItems = draftItems(revisions.getLast().id());
        Item actual = byId(currentItems).get(id);
        LocalDate date = LocalDate.parse(active.getBusinessDate());
        Item base = byId(draftItems(baseRevision(revisions, request.getBaseDraftVersion()).id())).get(id);
        if (base == null) {
            throw notFound();
        }
        Item reference = actual == null ? base : actual;
        Day day = days.day(date);
        long tag = request.getActivityTagId() == null ? reference.activityTagId() : id(request.getActivityTagId());
        TimeRange range = request.getTimeRange() == null ? range(reference) : resolve(request.getTimeRange(), day);
        String title = tag == reference.activityTagId() ? reference.lifeTitle()
                : lifeTitle(availableTag(text(tag)), range, schedule.effectiveDay(date));
        Item proposed = new Item(
                id,
                tag,
                millis(range.getStartAt()),
                millis(range.getEndAt()),
                title,
                reference.aiReason());
        checkDraftFields(
                active,
                revisions,
                base,
                actual,
                proposed,
                request.getTimeRange() != null,
                request.getActivityTagId() != null,
                false);
        List<Item> changed = currentItems.stream().map(item -> item.planItemId() == id ? proposed : item).toList();
        return saveDraftEdit(active, changed, key, operation, request, scope, 200, clock.instant());
    }

    @Override
    @Transactional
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
    @Transactional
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
        Draft draft = active(id, request.getBaseDraftVersion());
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
        transitionDraft(draft, "PUBLISHED", null, now);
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
    @Transactional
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
        if (!request.getReason().isPresent()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "请提供拒绝理由或 null");
        }
        Draft draft = active(id, request.getBaseDraftVersion());
        Instant now = clock.instant();
        long operationId = audit.operation(operation, false, now);
        transitionDraft(draft, "REJECTED", request.getReason().orElse(null), now);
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
    @Transactional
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
        if (request.getBasePlanVersion() > plan.getVersion()) {
            throw error(HttpStatus.BAD_REQUEST, VALIDATION_FAILED, "计划版本不存在");
        }
        requireLife(request.getKind(), request.getTaskId(), request.getReview());
        Instant now = clock.instant();
        long id = newIdentity(date, now);
        Item item = newItem(
                id,
                availableTag(request.getActivityTagId()),
                request.getTimeRange(),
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
    @Transactional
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
        TimeRange range = resolve(request.getTimeRange(), days.day(LocalDate.parse(plan.getBusinessDate())));
        Item changed = new Item(
                id,
                old.activityTagId(),
                millis(range.getStartAt()),
                millis(range.getEndAt()),
                old.lifeTitle(),
                old.aiReason());
        checkPlanFields(plan, id, request.getBasePlanVersion(), old, changed, false);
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
    @Transactional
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
        Function<Long, ActivityTagRefVO> tags = references(lookupTags(snapshots.values().stream().flatMap(List::stream).toList()));
        Map<Long, List<Revision>> revisionsByDraft = ids.isEmpty() ? Map.of() : mapper.revisions(ids).stream()
                .collect(Collectors.groupingBy(Revision::draftId));
        List<DraftHistoryVO> histories = page.stream().limit(limit).map(draft -> {
            List<DraftRevisionVO> revisions = revisionsByDraft.getOrDefault(draft.getId(), List.of()).reversed().stream().map(revision -> {
                List<DraftRevisionItemVO> items = snapshots.getOrDefault(revision.id(), List.of()).stream().map(item -> new DraftRevisionItemVO()
                        .planItemId(text(item.planItemId())).kind(PlanItemKind.LIFE).title(item.lifeTitle())
                        .timeRange(range(item)).activityTag(tags.apply(item.activityTagId())).aiReason(item.aiReason())).toList();
                DraftRevisionKind kind = revision.channel().equals("WEB") ? DraftRevisionKind.WEB_EDIT
                        : revision.revisionNo() == 1 ? DraftRevisionKind.AI_GENERATED : DraftRevisionKind.AI_UPDATED;
                DraftRevisionVO view = new DraftRevisionVO(
                        text(revision.id()),
                        revision.revisionNo(),
                        kind,
                        source(revision),
                        items,
                        revision.aiSummary(),
                        List.of());
                if (revision.capacityStatus() != null) {
                    view.capacity(capacity(revision));
                }
                return view;
            }).toList();
            return new DraftHistoryVO(draftRecord(draft), revisions);
        }).toList();
        return new DraftHistoryPageVO(histories, drafts.count(date.toString(), filter),
                page.size() > limit ? cursor(page.get(limit - 1).getId()) : null);
    }

    @Override
    public PlanVersionPageVO planHistory(LocalDate date, String before, int limit) {
        DayPlan plan = mapper.plan(date.toString());
        if (plan == null) {
            return new PlanVersionPageVO(List.of(), 0, null);
        }
        List<PlanVersion> page = planVersions.page(plan.getId(), cursor(before), limit + 1);
        if (page.isEmpty()) {
            return new PlanVersionPageVO(List.of(), plan.getCurrentVersionNo(), null);
        }
        PlanVersion currentVersion = planVersions.version(plan.getId(), plan.getCurrentVersionNo());
        Set<Long> versionIds = page.stream().map(PlanVersion::getId).collect(Collectors.toSet());
        versionIds.add(currentVersion.getId());
        Map<Long, List<Item>> snapshots = versionItems(versionIds, plan.getPublishedDraftRevisionId());
        Map<Long, Item> current = byId(snapshots.getOrDefault(currentVersion.getId(), List.of()));
        Function<Long, ActivityTagRefVO> tags = references(lookupTags(snapshots.values().stream().flatMap(List::stream).toList()));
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
            PlanVersionVO result = new PlanVersionVO().versionNo(number).isCurrent(isCurrent).isFinal(isCurrent && frozen)
                    .change(sources.get(version.getOperationId()))
                    .origin(first ? PlanVersionOrigin.PUBLISHED_FROM_DRAFT : PlanVersionOrigin.PLAN_EDIT)
                    .itemCount(items.size()).changes(first ? List.of() : planChanges(prior, items, current))
                    .items(items.stream().map(item -> new PlanVersionItemVO(
                            text(item.planItemId()),
                            PlanItemKind.LIFE,
                            item.lifeTitle(),
                            tags.apply(item.activityTagId()),
                            range(item))).toList());
            if (first) {
                DayPlanMapper.DraftOrigin origin = mapper.draftOrigin(plan.getPublishedDraftRevisionId());
                result.draftOrigin(new PlanVersionDraftOriginVO(origin.aiGenerated(), origin.webEditedBeforePublish()));
            }
            history.add(result);
        }
        String next = page.size() > limit ? cursor(page.get(limit - 1).getVersionNo()) : null;
        return new PlanVersionPageVO(history, plan.getCurrentVersionNo(), next);
    }

    private static List<PlanVersionChangeVO> planChanges(List<Item> previous, List<Item> later, Map<Long, Item> current) {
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
            PlanVersionChangeKind kind = old == null ? PlanVersionChangeKind.ADDED : item == null ? PlanVersionChangeKind.REMOVED
                    : PlanVersionChangeKind.MOVED;
            PlanVersionChangeVO change = new PlanVersionChangeVO(
                    text(id),
                    item == null ? old.lifeTitle() : item.lifeTitle(),
                    kind,
                    current.containsKey(id));
            if (old != null) {
                change.before(range(old));
            }
            if (item != null) {
                change.after(range(item));
            }
            changes.add(change);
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
        boolean active = draft.getStatus().equals("ACTIVE");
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
                    blocked.add(new DraftBlockedActionVO(DraftAction.PUBLISH, DraftBlockReason.SCHEDULE_NOT_CONFIGURED));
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
        List<DraftItemVO> views = items.stream().map(item -> draftItem(item, tags, itemActions)).toList();
        DraftVO view = new DraftVO(
                text(draft.getId()),
                effective.businessDate(),
                draft.getVersion(),
                expired,
                effective.configured(),
                views,
                conflicts,
                allowed,
                blocked);
        Revision ai = latestAi(recent);
        if (ai == null) {
            return view;
        }
        AiRevisionSummaryVO aiSummary = new AiRevisionSummaryVO(
                ai.revisionNo() == 1 ? AiRevisionKind.GENERATED : AiRevisionKind.UPDATED,
                at(ai.createdAt()),
                ai.clientLabel(),
                ai.revisionNo() < latest.revisionNo());
        AiRationaleVO rationale = new AiRationaleVO(aiSummary, ai.aiSummary(), List.of());
        if (ai.capacityStatus() != null) {
            rationale.capacity(capacity(ai));
        }
        view.latestAiRevision(aiSummary).aiRationale(rationale);
        if (ai.revisionNo() > 1) {
            applyDiff(view, draft.getId(), mapper.revisions(List.of(draft.getId())), ai.revisionNo() - 2, items);
        }
        return view;
    }

    private void applyDiff(DraftVO view, long draft, List<Revision> revisions, int input, List<Item> items) {
        int beforeAi = input;
        while (beforeAi > 0 && revisions.get(beforeAi).channel().equals("WEB")) {
            beforeAi--;
        }
        Map<Long, List<Item>> stored = draftSnapshots(List.of(draft), beforeAi + 1);
        List<Map<Long, Item>> history = revisions.subList(beforeAi, revisions.size()).stream()
                .map(revision -> byId(stored.getOrDefault(revision.id(), List.of()))).toList();
        int prior = input - beforeAi;
        List<Map<Long, Item>> snapshots = history.subList(prior, history.size());
        Map<Long, Item> initial = snapshots.getFirst();
        Function<Long, ActivityTagRefVO> tags = references(lookupTags(initial.values()));
        Map<Long, Item> actual = byId(items);
        ArrayList<DraftItemVO> removed = new ArrayList<>();
        int added = 0;
        int moved = 0;
        int changed = 0;
        for (DraftItemVO shown : view.getItems()) {
            long id = id(shown.getPlanItemId());
            Item old = initial.get(id);
            Item current = actual.get(id);
            ArrayList<DraftItemChangeVO> changes = new ArrayList<>();
            if (old == null) {
                added++;
                changes.add(new DraftItemChangeVO(DraftChangeKind.ADDED, diffSources(
                        snapshots,
                        revisions,
                        input,
                        id,
                        null)));
            } else {
                if (!range(old).equals(range(current))) {
                    moved++;
                    changes.add(new DraftItemChangeVO(DraftChangeKind.MOVED,
                            diffSources(snapshots, revisions, input, id, DraftItemField.TIME_RANGE))
                            .field(DraftItemField.TIME_RANGE).baselineTimeRange(range(old)));
                }
                if (old.activityTagId() != current.activityTagId()) {
                    changed++;
                    changes.add(new DraftItemChangeVO(DraftChangeKind.FIELD_CHANGED,
                            diffSources(snapshots, revisions, input, id, DraftItemField.ACTIVITY_TAG))
                            .field(DraftItemField.ACTIVITY_TAG).baselineActivityTag(tags.apply(old.activityTagId())));
                }
            }
            shown.changes(changes).adjudications(adjudications(history, prior, id));
        }
        for (Item old : initial.values()) {
            if (!actual.containsKey(old.planItemId())) {
                DraftItemChangeVO change = new DraftItemChangeVO(DraftChangeKind.REMOVED, diffSources(
                        snapshots,
                        revisions,
                        input,
                        old.planItemId(),
                        null));
                removed.add(draftItem(old, tags, List.of()).changes(List.of(change)).adjudications(List.of()));
            }
        }
        view.diffSummary(new DraftDiffSummaryVO(added, removed.size(), moved, changed)).removedItems(removed);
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
                if (before != null && after != null && ObjectUtil.notEqual(diffField(before, field), diffField(after, field))) {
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

    private static DraftItemVO draftItem(Item item, Function<Long, ActivityTagRefVO> tags, List<DraftItemAction> actions) {
        return new DraftItemVO(
                text(item.planItemId()),
                PlanItemKind.LIFE,
                item.lifeTitle(),
                tags.apply(item.activityTagId()),
                range(item),
                minutes(item),
                item.aiReason(),
                actions);
    }

    // 日计划响应模型迁移后直接使用 settings 的 BusinessDayVO。
    private static com.planloom.generated.model.BusinessDayVO generatedBusinessDay(BusinessDayVO day,
            boolean scheduleConfigured) {
        List<DayBlockedActionVO> blocked = day.blockedActions().stream()
                .map(action -> new DayBlockedActionVO(DayAction.valueOf(action.action().name()),
                        DayBlockReason.valueOf(action.reason().name())))
                .toList();
        List<DayAction> allowed = new ArrayList<>(day.allowedActions().stream()
                .map(action -> DayAction.valueOf(action.name())).toList());
        return new com.planloom.generated.model.BusinessDayVO(day.businessDate(), day.startAt(), day.endAt(), day.zoneId(),
                com.planloom.generated.model.DayRelation.valueOf(day.relation().name()),
                day.planLayerFrozen(), scheduleConfigured, allowed, blocked);
    }

    private DayPlanItemVO planItem(DayPlan plan, Item item, BusinessDayVO day, List<SchedulingConflictVO> conflicts,
                                   Function<Long, ActivityTagRefVO> tags, PlanItemExecutionVO state, boolean mcp) {
        Instant now = clock.instant();
        long elapsedMillis = 1_000L * Objects.requireNonNullElse(state.getActualSeconds().orElse(null), 0);
        Optional<ExecutionSegmentVO> running = state.getSegments().stream()
                .filter(segment -> segment.getState() == SegmentState.RUNNING && !segment.getVoided()).findFirst();
        if (running.isPresent()) {
            elapsedMillis += Math.max(0, Duration.between(running.get().getStartedAt().toInstant(), now).toMillis());
        }
        PlanItemHintsVO hints = new PlanItemHintsVO(now.toEpochMilli() >= item.startAt(), elapsedMillis > item.endAt() - item.startAt());
        ArrayList<PlanItemAction> allowed = new ArrayList<>();
        ArrayList<PlanItemBlockedActionVO> blocked = new ArrayList<>();
        if (!mcp) {
            allowed.add(PlanItemAction.EDIT_NOTE);
            if (day.planLayerFrozen()) {
                blocked.add(new PlanItemBlockedActionVO(PlanItemAction.EDIT_TIME_RANGE, PlanItemBlockReason.PLAN_LAYER_FROZEN));
                blocked.add(new PlanItemBlockedActionVO(PlanItemAction.DELETE, PlanItemBlockReason.PLAN_LAYER_FROZEN));
            } else {
                allowed.add(PlanItemAction.EDIT_TIME_RANGE);
                List<ExecutionFact> facts = executionFacts(state);
                if (facts.isEmpty()) {
                    allowed.add(PlanItemAction.DELETE);
                } else {
                    blocked.add(new PlanItemBlockedActionVO(PlanItemAction.DELETE, PlanItemBlockReason.HAS_EXECUTION_FACTS)
                            .facts(facts));
                }
            }
            if (day.relation() == DayRelation.FUTURE) {
                for (PlanItemAction action : List.of(
                        PlanItemAction.START_TIMER,
                        PlanItemAction.ADD_SEGMENT,
                        PlanItemAction.CHANGE_STATUS)) {
                    blocked.add(new PlanItemBlockedActionVO(action, PlanItemBlockReason.FUTURE_DATE_NOTE_ONLY));
                }
            } else {
                allowed.add(PlanItemAction.ADD_SEGMENT);
                allowed.add(PlanItemAction.CHANGE_STATUS);
                if (running.isPresent()) {
                    allowed.add(PlanItemAction.STOP_TIMER);
                } else if (day.relation() == DayRelation.TODAY) {
                    ExecutionStatus status = state.getStatus();
                    if (status == ExecutionStatus.COMPLETED || status == ExecutionStatus.INCOMPLETE) {
                        blocked.add(new PlanItemBlockedActionVO(PlanItemAction.START_TIMER, PlanItemBlockReason.EXECUTION_NOT_RESUMED));
                    } else {
                        allowed.add(PlanItemAction.START_TIMER);
                    }
                }
            }
        }
        List<SchedulingConflictVO> itemConflicts = conflicts.stream().filter(conflict -> conflict.getPlanItemIds().contains(text(item.planItemId()))).toList();
        return new DayPlanItemVO(
                text(item.planItemId()),
                plan.getVersion(),
                PlanItemKind.LIFE,
                item.lifeTitle(),
                tags.apply(item.activityTagId()),
                range(item),
                minutes(item),
                item.aiReason(),
                itemConflicts,
                hints,
                state,
                allowed,
                blocked);
    }

    private static List<ExecutionFact> executionFacts(PlanItemExecutionVO state) {
        ArrayList<ExecutionFact> facts = new ArrayList<>();
        if (state.getStatus() != ExecutionStatus.NOT_STARTED) {
            facts.add(ExecutionFact.STATUS);
        }
        if (state.getSegments().stream().anyMatch(segment -> !segment.getVoided())) {
            facts.add(ExecutionFact.SEGMENT);
        }
        if (state.getNote() != null && !state.getNote().getVoided()) {
            facts.add(ExecutionFact.NOTE);
        }
        return facts;
    }

    private Draft active(long id, Long expected) {
        Draft requested = requiredDraft(id);
        Draft current = drafts.active(requested.getBusinessDate());
        if (current == null || current.getId() != id || (expected != null && !expected.equals(current.getVersion()))) {
            throw draftChanged(text(id), requested, current);
        }
        if (expired(current)) {
            throw error(HttpStatus.CONFLICT, DRAFT_EXPIRED, "草稿已过期");
        }
        return current;
    }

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
            Long rejected = latest.getStatus().equals("REJECTED") ? mapper.rejectionOperation(latest.getId()) : null;
            change = rejected == null ? source(revisions.getLast()) : audit.source(rejected);
            if (latest.getStatus().equals("PUBLISHED")) {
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
        for (int index = revisions.size() - 2; index >= 0; index--) {
            Object before = diffField(snapshotItem(snapshots, revisions.get(index).id(), id), field);
            if (ObjectUtil.notEqual(before, after)) {
                return source(revisions.get(index + 1));
            }
        }
        return source(revisions.getFirst());
    }

    private Map<Long, List<Item>> draftSnapshots(List<Long> draft, int from) {
        return mapper.snapshots(draft, from).stream().collect(Collectors.groupingBy(DayPlanMapper.DraftSnapshot::revisionId,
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

    private static VersionConflictField conflictField(String field, FieldValue actual, FieldValue proposed, LastChange change, boolean delete) {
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
                result.add(new SchedulingConflictVO(SchedulingConflictType.TIME_OVERLAP,
                        List.of(text(previous.planItemId()), text(item.planItemId())), at(item.startAt())));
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
                result.add(new SchedulingConflictVO(type, List.of(text(item.planItemId())), at(item.startAt()))
                        .occupation(new OccupationConflictDetailVO(
                                generatedTagReference(conflictingSlot.activityTag()),
                                conflictingSlot.activityName(), generatedTimeRange(conflictingSlot.timeRange()))));
            } else {
                result.add(new SchedulingConflictVO(SchedulingConflictType.CAPACITY_EXCEEDED,
                        List.of(text(item.planItemId())), at(item.startAt())).capacity(
                        new CapacityConflictDetailVO(
                                minutes(item),
                                scheduleDay.configured() ? 0 : null,
                                !scheduleDay.configured())));
            }
        }
        return result;
    }

    private static BusinessException conflicts(HttpStatus status, ProblemCode code, List<SchedulingConflictVO> conflicts) {
        return new BusinessException(status, code, "安排仍有排程冲突", problem -> problem.setSchedulingConflicts(conflicts));
    }

    private static void requireLife(PlanItemKind kind, String task, ReviewRefDTO review) {
        if (kind != PlanItemKind.LIFE || task != null || review != null) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, REFERENCE_INVALID, "当前版本仅支持不关联任务或复习的生活计划项");
        }
    }

    private Item newItem(long id, ActivityTagVO tag, TimeRangeDTO input, String aiReason, Day day, EffectiveScheduleDayVO effective) {
        TimeRange range = resolve(input, day);
        return new Item(
                id,
                id(tag.activityTagId()),
                millis(range.getStartAt()),
                millis(range.getEndAt()),
                lifeTitle(tag, range, effective),
                aiReason);
    }

    private ActivityTagVO availableTag(String id) {
        ActivityTagVO tag;
        try {
            tag = schedule.tag(id);
        } catch (BusinessException problem) {
            if (problem.problem().getCode() == NOT_FOUND) {
                throw error(HttpStatus.UNPROCESSABLE_ENTITY, ACTIVITY_TAG_UNAVAILABLE, "活动标签不可用于生活计划");
            }
            throw problem;
        }
        return availableTag(tag);
    }

    private static ActivityTagVO availableTag(ActivityTagVO tag) {
        if (tag == null || tag.category() != ActivityTagCategory.LIFE || !tag.includeInPlan()
                || tag.disabledAt() != null) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, ACTIVITY_TAG_UNAVAILABLE, "活动标签不可用于生活计划");
        }
        return tag;
    }

    private static String lifeTitle(ActivityTagVO tag, TimeRange range, EffectiveScheduleDayVO effective) {
        EffectiveSlotVO slot = matchingSlot(effective, id(tag.activityTagId()), range);
        return slot == null || slot.activityName() == null ? tag.name() : slot.activityName();
    }

    private static EffectiveSlotVO matchingSlot(EffectiveScheduleDayVO effective, long tag, TimeRange time) {
        Instant start = time.getStartAt().toInstant();
        Instant end = time.getEndAt().toInstant();
        return effective.slots().stream().filter(slot -> slot.activityTag().activityTagId().equals(text(tag)))
                .filter(slot -> !slot.timeRange().startAt().toInstant().isAfter(start)
                        && !slot.timeRange().endAt().toInstant().isBefore(end))
                .findFirst().orElse(null);
    }

    private TimeRange resolve(TimeRangeDTO input, Day day) {
        LocalDateTimeDTO startTime = input.getStart();
        LocalDateTimeDTO endTime = input.getEnd();
        Instant start = days.resolve(startTime.getLocal(), startTime.getOffsetMinutes().orElse(null), day.zone());
        Instant end = days.resolve(endTime.getLocal(), endTime.getOffsetMinutes().orElse(null), day.zone());
        if (!start.isBefore(end) || java.time.Duration.between(start, end).toMinutes() > Integer.MAX_VALUE) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, INVALID_LOCAL_TIME, "计划时段的起止范围无效");
        }
        if (start.isBefore(day.start()) || !start.isBefore(day.end())) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, START_OUTSIDE_BUSINESS_DATE, "开始时刻不在该业务日内");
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
                    com.planloom.generated.model.ActivityTagCategory.valueOf(tag.category().name()),
                    tag.builtinCode(), color == null ? null : color.wireValue());
        };
    }

    private static ActivityTagRefVO generatedTagReference(com.planloom.schedule.model.vo.ActivityTagRefVO tag) {
        return new ActivityTagRefVO(tag.activityTagId(), tag.name(),
                com.planloom.generated.model.ActivityTagCategory.valueOf(tag.category().name()),
                tag.builtinCode(), tag.colorKey());
    }

    private static TimeRange generatedTimeRange(com.planloom.common.model.enums.TimeRange range) {
        return new TimeRange(range.startAt(), range.endAt());
    }

    private static CapacitySnapshotVO capacity(Revision revision) {
        Integer allocatable = revision.capacityAllocatableMinutes();
        Integer scheduled = revision.capacityScheduledMinutes();
        return new CapacitySnapshotVO(CapacityStatus.valueOf(revision.capacityStatus()), allocatable,
                scheduled, allocatable == null ? null : allocatable - scheduled);
    }

    private static Revision latestAi(List<Revision> revisions) {
        return revisions.reversed().stream().filter(revision -> revision.channel().equals("MCP")).findFirst().orElse(null);
    }

    private static LastChange source(Revision revision) {
        return new LastChange(
                OperationChannel.valueOf(revision.channel()),
                revision.clientLabel(),
                at(revision.createdAt()));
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
        Map<Long, List<Item>> result = new HashMap<>();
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
                text(draft.getId()),
                LocalDate.parse(draft.getBusinessDate()),
                DraftStatus.valueOf(draft.getStatus()),
                draft.getStatus().equals("ACTIVE") && expired(draft),
                draft.getVersion(),
                at(draft.getCreatedAt()),
                draft.getResolvedAt() == null ? null : at(draft.getResolvedAt()),
                draft.getRejectedReason());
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
                plan.getCurrentVersionNo(),
                plan.getCurrentVersionNo(),
                plan.getVersion(),
                at(plan.getPublishedAt()),
                count,
                count);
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
