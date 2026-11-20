package com.planloom.execution.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.dayplan.service.DayPlanItems;
import com.planloom.dayplan.service.DayPlanItems.CurrentItem;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.PlanItemExecutionMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.PlanItemExecution;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.service.ExecutionService;
import com.planloom.generated.model.*;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDayService.Day;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.function.LongFunction;
import java.util.stream.Collectors;

import static com.planloom.generated.model.ExecutionStatus.*;
import static com.planloom.generated.model.ProblemCode.*;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.GONE;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExecutionServiceImpl implements ExecutionService {
    private static final String PLAN_EXECUTION = "PLAN_ITEM_EXECUTION";
    private static final String ACTIVITY = "UNPLANNED_ACTIVITY";
    private static final String SEGMENT = "EXECUTION_SEGMENT";
    private static final String SELF_VOIDED = "SELF";
    private static final String ACTIVITY_VOIDED = "ACTIVITY";

    private final AuditService audit;
    private final BusinessDayService days;
    private final Clock clock;
    private final DayPlanItems items;
    private final ExecutionSegmentMapper segments;
    private final IdentifierGenerator ids;
    private final PlanItemExecutionMapper executions;
    private final ScheduleService schedule;
    private final UnplannedActivityMapper activities;

    @Override
    @Transactional
    public void initialize(long planItemId, Instant now) {
        executions.insert(emptyExecution(planItemId, now));
    }

    @Override
    public PlanItemExecutionVO planItemExecution(long planItemId, String title) {
        return executionView(executions.selectById(planItemId), planSegments(planItemId), title);
    }

    @Override
    public Map<Long, PlanItemExecutionVO> planItemExecutions(Map<Long, String> titles) {
        if (titles.isEmpty()) {
            return Map.of();
        }
        var states = executions.selectByIds(titles.keySet()).stream()
                .collect(Collectors.toMap(PlanItemExecution::getPlanItemId, Function.identity()));
        var grouped = segments.selectList(Wrappers.<ExecutionSegment>lambdaQuery()
                        .in(ExecutionSegment::getPlanItemId, titles.keySet())
                        .orderByAsc(ExecutionSegment::getStartedAt, ExecutionSegment::getId)).stream()
                .collect(Collectors.groupingBy(ExecutionSegment::getPlanItemId));
        Map<Long, PlanItemExecutionVO> result = new HashMap<>();
        titles.forEach((id, title) ->
                result.put(id, executionView(states.get(id), grouped.getOrDefault(id, List.of()), title)));
        return result;
    }

    private PlanItemExecutionVO executionView(PlanItemExecution execution, List<ExecutionSegment> records, String title) {
        var views = records.stream().map(segment -> segmentView(segment, title)).toList();
        var view = new PlanItemExecutionVO(
                execution == null ? 0L : execution.getVersion(),
                execution == null ? NOT_STARTED : execution.getStatus(),
                null, null, null, List.of(), views, actualSeconds(records));
        if (execution != null) {
            view.note(noteView(execution.getNote(), execution.getNoteVoidedAt()));
        }
        return view;
    }

    @Override
    public List<ExecutionFact> facts(long planItemId) {
        PlanItemExecution execution = executions.selectById(planItemId);
        var facts = new ArrayList<ExecutionFact>();
        if (execution != null && execution.getStatus() != NOT_STARTED) {
            facts.add(ExecutionFact.STATUS);
        }
        if (planSegments(planItemId).stream().anyMatch(s -> s.getVoidedAt() == null)) {
            facts.add(ExecutionFact.SEGMENT);
        }
        if (execution != null && execution.getNote() != null && execution.getNoteVoidedAt() == null) {
            facts.add(ExecutionFact.NOTE);
        }
        return List.copyOf(facts);
    }

    @Override
    public List<UnplannedActivityVO> unplannedActivities(LocalDate date, LocalDate currentDate, boolean mcp) {
        return activities.selectList(Wrappers.<UnplannedActivity>lambdaQuery()
                .eq(UnplannedActivity::getBusinessDate, date.toString())
                .orderByAsc(UnplannedActivity::getId)).stream()
                .map(activity -> {
                    var view = activityView(activity, currentDate);
                    if (mcp) {
                        view.allowedActions(List.of()).blockedActions(List.of());
                    }
                    return view;
                }).toList();
    }

    @Override
    public Optional<ExecutionSegmentVO> runningTimer() {
        return Optional.ofNullable(running()).map(this::segmentView);
    }

    @Override
    @Transactional
    public UnplannedActivityVO createUnplannedActivity(LocalDate date, String key, CreateUnplannedActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(key, "createUnplannedActivity", date, request, 201, ACTIVITY, now,
                id -> activityView(activity(id, true), today), operation -> {
                    ensureOpen(date, today);
                    if (request.getTaskId() != null) {
                        throw new BusinessException(UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "当前切片不支持关联任务");
                    }
                    if (request.getReview() != null) {
                        throw new BusinessException(UNPROCESSABLE_CONTENT, NOT_LINKED_TO_TASK, "标记为复习前需要关联任务");
                    }
                    Day day = days.fix(date);
                    Long tag = enabledTag(request.getActivityTagId());
                    String name = activityName(request.getName());
                    var record = new UnplannedActivity();
                    record.setId(nextId(record));
                    record.setBusinessDate(date.toString());
                    record.setName(name);
                    record.setActivityTagId(tag);
                    record.setNote(request.getNote());
                    record.setVersion(0L);
                    record.setCreatedAt(now.toEpochMilli());
                    record.setUpdatedAt(now.toEpochMilli());
                    activities.insert(record);
                    audit.revision(operation, ACTIVITY, record.getId(), 0, "name", null, name);
                    audit.revision(operation, ACTIVITY, record.getId(), 0, "activityTagId", null, tag.toString());
                    if (request.getNote() != null) {
                        audit.revision(operation, ACTIVITY, record.getId(), 0, "note", null, request.getNote());
                    }
                    if (request.getTimeRange() != null) {
                        insertSegment(null, record.getId(), date, resolve(request.getTimeRange(), day, now), operation, now);
                    }
                    return record.getId();
                });
    }

    @Override
    @Transactional
    public UnplannedActivityVO updateUnplannedActivity(long id, String key, UpdateUnplannedActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(key, "updateUnplannedActivity", id, request, 200, ACTIVITY, now,
                resource -> activityView(activity(resource, true), today), operation -> {
                    var record = activity(id, false);
                    requireActive(record.getVoidedAt());
                    if (request.getTaskId().isPresent() || request.getReview().isPresent()
                            || request.getEstimatedProgress().isPresent() || request.getExecutionPosition().isPresent()
                            || request.getIssue().isPresent() || request.getDisposition().isPresent()) {
                        throw invalid("execution", "当前活动仅支持修改名称、活动标签和备注");
                    }
                    if (request.getName() == null && request.getActivityTagId() == null && !request.getNote().isPresent()) {
                        throw invalid("name", "至少提交一个可修改字段");
                    }
                    var changes = new ArrayList<Change>();
                    String name = record.getName();
                    Long tag = record.getActivityTagId();
                    String note = record.getNote();
                    if (request.getName() != null) {
                        name = activityName(request.getName());
                        changes.add(new Change("name", record.getName(), name));
                    }
                    if (request.getActivityTagId() != null) {
                        tag = enabledTag(request.getActivityTagId());
                        changes.add(new Change("activityTagId", record.getActivityTagId().toString(), tag.toString()));
                    }
                    if (request.getNote().isPresent()) {
                        requireActive(record.getNoteVoidedAt());
                        note = request.getNote().orElse(null);
                        changes.add(new Change("note", record.getNote(), note));
                    }
                    checkVersion(ACTIVITY, id, record.getVersion(), request.getBaseVersion(), false, changes);
                    long version = record.getVersion() + 1;
                    if (revise(operation, ACTIVITY, id, version, changes)) {
                        activities.update(Wrappers.<UnplannedActivity>lambdaUpdate().eq(UnplannedActivity::getId, id)
                                .set(UnplannedActivity::getName, name).set(UnplannedActivity::getActivityTagId, tag)
                                .set(UnplannedActivity::getNote, note).set(UnplannedActivity::getVersion, version)
                                .set(UnplannedActivity::getUpdatedAt, now.toEpochMilli()));
                    }
                    return id;
                });
    }

    @Override
    @Transactional
    public UnplannedActivityVO setActivityVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        String operationId = voided ? "voidUnplannedActivity" : "restoreUnplannedActivity";
        return write(key, operationId, id, request, 200, ACTIVITY, now,
                resource -> activityView(activity(resource, true), today), operation -> {
                    var record = activity(id, false);
                    var change = new Change("voided", record.getVoidedAt() != null, voided);
                    checkVersion(ACTIVITY, id, record.getVersion(), request.getBaseVersion(), true, List.of(change));
                    requireVoidState(record.getVoidedAt(), voided);
                    var records = activitySegments(id);
                    var selected = records.stream().filter(segment -> voided
                            ? segment.getVoidedAt() == null
                            : ACTIVITY_VOIDED.equals(segment.getVoidSource())).toList();
                    if (voided) {
                        var activeTimer = selected.stream().filter(segment -> segment.getEndedAt() == null).findFirst();
                        activeTimer.ifPresent(segment -> { throw timerConflict(TIMER_RUNNING, segment); });
                    } else {
                        var conflicts = selected.stream()
                                .flatMap(segment -> overlaps(segment.getStartedAt(), segment.getEndedAt(), segment.getId()).stream())
                                .toList();
                        requireNoOverlap(conflicts);
                    }
                    long version = record.getVersion() + 1;
                    activities.update(Wrappers.<UnplannedActivity>lambdaUpdate().eq(UnplannedActivity::getId, id)
                            .set(UnplannedActivity::getVoidedAt, voided ? now.toEpochMilli() : null)
                            .set(UnplannedActivity::getVersion, version)
                            .set(UnplannedActivity::getUpdatedAt, now.toEpochMilli()));
                    revise(operation, ACTIVITY, id, version, List.of(change));
                    for (var segment : selected) {
                        changeSegmentVoid(segment, voided ? ACTIVITY_VOIDED : null, operation, now);
                    }
                    return id;
                });
    }

    @Override
    @Transactional
    public UnplannedActivityVO setActivityNoteVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        String operationId = voided ? "voidUnplannedActivityNote" : "restoreUnplannedActivityNote";
        return write(key, operationId, id, request, 200, ACTIVITY, now,
                resource -> activityView(activity(resource, true), today), operation -> {
                    var record = activity(id, false);
                    requireActive(record.getVoidedAt());
                    requireNote(record.getNote());
                    var change = new Change("noteVoided", record.getNoteVoidedAt() != null, voided);
                    checkVersion(ACTIVITY, id, record.getVersion(), request.getBaseVersion(), true, List.of(change));
                    requireVoidState(record.getNoteVoidedAt(), voided);
                    long version = record.getVersion() + 1;
                    activities.update(Wrappers.<UnplannedActivity>lambdaUpdate().eq(UnplannedActivity::getId, id)
                            .set(UnplannedActivity::getNoteVoidedAt, voided ? now.toEpochMilli() : null)
                            .set(UnplannedActivity::getVersion, version)
                            .set(UnplannedActivity::getUpdatedAt, now.toEpochMilli()));
                    revise(operation, ACTIVITY, id, version, List.of(change));
                    return id;
                });
    }

    @Override
    @Transactional
    public void updatePlanItemExecution(long id, String key, UpdatePlanItemExecutionDTO request) {
        Instant now = now();
        write(key, "updatePlanItemExecution", id, request, 200, PLAN_EXECUTION, now, resource -> resource, operation -> {
            currentItem(id);
            if (request.getEstimatedProgress().isPresent() || request.getExecutionPosition().isPresent()
                    || request.getIssue().isPresent() || request.getDisposition().isPresent()) {
                throw new BusinessException(UNPROCESSABLE_CONTENT, FIELD_NOT_APPLICABLE, "生活计划项仅支持修改备注");
            }
            if (!request.getNote().isPresent()) {
                throw invalid("note", "至少提交一个可修改字段");
            }
            var record = execution(id, now);
            requireActive(record.getNoteVoidedAt());
            String note = request.getNote().orElse(null);
            var change = new Change("note", record.getNote(), note);
            checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.getBaseVersion(), false, List.of(change));
            long version = record.getVersion() + 1;
            if (revise(operation, PLAN_EXECUTION, id, version, List.of(change))) {
                executions.update(Wrappers.<PlanItemExecution>lambdaUpdate().eq(PlanItemExecution::getPlanItemId, id)
                        .set(PlanItemExecution::getNote, note)
                        .set(PlanItemExecution::getVersion, version)
                        .set(PlanItemExecution::getUpdatedAt, now.toEpochMilli()));
            }
            return id;
        });
    }

    @Override
    @Transactional
    public void updatePlanItemStatus(long id, String key, UpdateExecutionStatusDTO request) {
        Instant now = now();
        write(key, "updatePlanItemExecutionStatus", id, request, 200, PLAN_EXECUTION, now, resource -> resource, operation -> {
            var item = currentItem(id);
            ensureOpen(item.date(), days.currentDate(now));
            var record = execution(id, now);
            var change = new Change("status", record.getStatus(), request.getStatus());
            checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.getBaseVersion(), false, List.of(change));
            var active = running();
            if (active != null && !Objects.equals(active.getPlanItemId(), id)) {
                active = null;
            }
            if (request.getStatus() == NOT_STARTED && planSegments(id).stream().anyMatch(s -> s.getVoidedAt() == null)) {
                throw new BusinessException(CONFLICT, EXECUTION_STATUS_INCONSISTENT, "已有有效的执行时段");
            }
            bindRunningTimer(active, request.getStopRunningSegmentId(), TIMER_RUNNING);
            if (active != null) {
                stop(active, now, operation, now);
            }
            changeExecutionStatus(record, request.getStatus(), operation, now);
            return id;
        });
    }

    @Override
    @Transactional
    public void setPlanItemNoteVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        String operationId = voided ? "voidPlanItemNote" : "restorePlanItemNote";
        write(key, operationId, id, request, 200, PLAN_EXECUTION, now, resource -> resource, operation -> {
            currentItem(id);
            var record = execution(id, now);
            requireNote(record.getNote());
            var change = new Change("noteVoided", record.getNoteVoidedAt() != null, voided);
            checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.getBaseVersion(), true, List.of(change));
            requireVoidState(record.getNoteVoidedAt(), voided);
            long version = record.getVersion() + 1;
            executions.update(Wrappers.<PlanItemExecution>lambdaUpdate().eq(PlanItemExecution::getPlanItemId, id)
                    .set(PlanItemExecution::getNoteVoidedAt, voided ? now.toEpochMilli() : null)
                    .set(PlanItemExecution::getVersion, version)
                    .set(PlanItemExecution::getUpdatedAt, now.toEpochMilli()));
            revise(operation, PLAN_EXECUTION, id, version, List.of(change));
            return id;
        });
    }

    @Override
    @Transactional
    public ExecutionSegmentVO startPlanItemTimer(long id, String key, StartPlanItemTimerDTO request) {
        Instant now = now();
        return writeSegment(key, "startPlanItemTimer", id, request, 201, now, operation -> {
            var item = currentItem(id);
            requireCurrentDate(item.date(), now);
            var record = execution(id, now);
            var changes = record.getStatus() == IN_PROGRESS ? List.<Change>of()
                    : List.of(new Change("status", record.getStatus(), IN_PROGRESS));
            checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.getBaseVersion(), false, changes);
            if ((record.getStatus() == COMPLETED || record.getStatus() == INCOMPLETE)
                    && !Boolean.TRUE.equals(request.getResumeExecution())) {
                throw new BusinessException(CONFLICT, EXECUTION_NOT_RESUMED, "请先确认恢复执行");
            }
            stopForSwitch(request.getStopRunningSegmentId(), operation, now);
            long segmentId = insertSegment(id, null, item.date(), new SegmentRange(now, null), operation, now);
            changeExecutionStatus(record, IN_PROGRESS, operation, now);
            return segmentId;
        });
    }

    @Override
    @Transactional
    public ExecutionSegmentVO startActivityTimer(long id, String key, StartUnplannedActivityTimerDTO request) {
        Instant now = now();
        return writeSegment(key, "startUnplannedActivityTimer", id, request, 201, now, operation -> {
            var record = activity(id, false);
            requireActive(record.getVoidedAt());
            LocalDate date = LocalDate.parse(record.getBusinessDate());
            requireCurrentDate(date, now);
            checkVersion(ACTIVITY, id, record.getVersion(), request.getBaseVersion(), false, List.of());
            stopForSwitch(request.getStopRunningSegmentId(), operation, now);
            return insertSegment(null, id, date, new SegmentRange(now, null), operation, now);
        });
    }

    @Override
    @Transactional
    public ExecutionSegmentVO stopTimer(long id, String key, StopTimerDTO request) {
        Instant now = now();
        return writeSegment(key, "stopTimer", id, request, 200, now, operation -> {
            var record = segment(id, false);
            if (record.getEndedAt() != null || record.getVoidedAt() != null) {
                throw timerConflict(RUNNING_TIMER_CHANGED, running());
            }
            Instant end = request.getEndedAt() == null ? now : days.resolve(request.getEndedAt(),
                    days.day(LocalDate.parse(record.getBusinessDate())).zone());
            var change = new Change("endedAt", offset(record.getEndedAt()), OffsetDateTime.ofInstant(end, ZoneOffset.UTC));
            checkVersion(SEGMENT, id, record.getVersion(), request.getBaseVersion(), true, List.of(change));
            stop(record, end, operation, now);
            return id;
        });
    }

    @Override
    @Transactional
    public ExecutionSegmentVO createPlanItemSegment(long id, String key, CreatePlanItemSegmentDTO request) {
        Instant now = now();
        return writeSegment(key, "createPlanItemExecutionSegment", id, request, 201, now, operation -> {
            var item = currentItem(id);
            var range = resolve(request.getTimeRange(), days.day(item.date()), now);
            var execution = execution(id, now);
            var changes = execution.getStatus() == NOT_STARTED
                    ? List.of(new Change("status", NOT_STARTED, IN_PROGRESS)) : List.<Change>of();
            checkVersion(PLAN_EXECUTION, id, execution.getVersion(), request.getBaseVersion(), false, changes);
            long segmentId = insertSegment(id, null, item.date(), range, operation, now);
            startExecutionIfNeeded(execution, operation, now);
            return segmentId;
        });
    }

    @Override
    @Transactional
    public ExecutionSegmentVO createActivitySegment(long id, String key, CreateUnplannedActivitySegmentDTO request) {
        Instant now = now();
        return writeSegment(key, "createUnplannedActivityExecutionSegment", id, request, 201, now, operation -> {
            var record = activity(id, false);
            requireActive(record.getVoidedAt());
            LocalDate date = LocalDate.parse(record.getBusinessDate());
            return insertSegment(null, id, date, resolve(request.getTimeRange(), days.day(date), now), operation, now);
        });
    }

    @Override
    @Transactional
    public ExecutionSegmentVO updateSegment(long id, String key, UpdateExecutionSegmentDTO request) {
        Instant now = now();
        return writeSegment(key, "updateExecutionSegment", id, request, 200, now, operation -> {
            var record = segment(id, false);
            requireActive(record.getVoidedAt());
            if (record.getEndedAt() == null) {
                throw timerConflict(TIMER_RUNNING, record);
            }
            var day = days.day(LocalDate.parse(record.getBusinessDate()));
            Instant start = keepOriginalPrecision(days.resolve(request.getTimeRange().getStart(), day.zone()),
                    record.getStartedAt());
            Instant end = keepOriginalPrecision(days.resolve(request.getTimeRange().getEnd(), day.zone()),
                    record.getEndedAt());
            var range = validateRange(start, end, day, now);
            var change = new Change("timeRange",
                    new TimeRange(offset(record.getStartedAt()), offset(record.getEndedAt())),
                    new TimeRange(offset(range.start().toEpochMilli()), offset(range.end().toEpochMilli())));
            checkVersion(SEGMENT, id, record.getVersion(), request.getBaseVersion(), true, List.of(change));
            requireNoOverlap(overlaps(range.start().toEpochMilli(), range.end().toEpochMilli(), id));
            long version = record.getVersion() + 1;
            if (revise(operation, SEGMENT, id, version, List.of(change))) {
                segments.update(Wrappers.<ExecutionSegment>lambdaUpdate().eq(ExecutionSegment::getId, id)
                        .set(ExecutionSegment::getStartedAt, range.start().toEpochMilli())
                        .set(ExecutionSegment::getEndedAt, range.end().toEpochMilli())
                        .set(ExecutionSegment::getVersion, version)
                        .set(ExecutionSegment::getUpdatedAt, now.toEpochMilli()));
            }
            return id;
        });
    }

    @Override
    @Transactional
    public ExecutionSegmentVO setSegmentVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        String operationId = voided ? "voidExecutionSegment" : "restoreExecutionSegment";
        return writeSegment(key, operationId, id, request, 200, now, operation -> {
            var record = segment(id, false);
            var change = new Change("voided", record.getVoidedAt() != null, voided);
            checkVersion(SEGMENT, id, record.getVersion(), request.getBaseVersion(), true, List.of(change));
            requireVoidState(record.getVoidedAt(), voided);
            if (record.getEndedAt() == null) {
                throw timerConflict(TIMER_RUNNING, record);
            }
            if (!voided) {
                if (record.getUnplannedActivityId() != null) {
                    requireActive(activity(record.getUnplannedActivityId(), false).getVoidedAt());
                }
                requireNoOverlap(overlaps(record.getStartedAt(), record.getEndedAt(), id));
            }
            changeSegmentVoid(record, voided ? SELF_VOIDED : null, operation, now);
            if (!voided && record.getPlanItemId() != null) {
                startExecutionIfNeeded(execution(record.getPlanItemId(), now), operation, now);
            }
            return id;
        });
    }

    private <T> T write(String key, String operationId, Object scope, Object request, int status, String resourceType,
                        Instant now, LongFunction<T> readBack, LongFunction<Long> mutation) {
        var existing = audit.replay(key, operationId, false, request, scope,
                saved -> readBack.apply(saved.resourceId()));
        if (existing != null) {
            return existing.body();
        }
        long operation = audit.operation(operationId, false, now);
        long id = mutation.apply(operation);
        audit.record(key, operationId, false, request, scope, status, resourceType, id, operation, now);
        return readBack.apply(id);
    }

    private ExecutionSegmentVO writeSegment(String key, String operationId, long scope, Object request, int status,
                                             Instant now, LongFunction<Long> mutation) {
        return write(key, operationId, scope, request, status, SEGMENT, now,
                id -> segmentView(segment(id, true)), mutation);
    }

    private List<ExecutionSegment> planSegments(long id) {
        return segments.selectList(Wrappers.<ExecutionSegment>lambdaQuery()
                .eq(ExecutionSegment::getPlanItemId, id).orderByAsc(ExecutionSegment::getStartedAt, ExecutionSegment::getId));
    }

    private List<ExecutionSegment> activitySegments(long id) {
        return segments.selectList(Wrappers.<ExecutionSegment>lambdaQuery()
                .eq(ExecutionSegment::getUnplannedActivityId, id).orderByAsc(ExecutionSegment::getStartedAt, ExecutionSegment::getId));
    }

    private ExecutionSegment running() {
        return segments.selectOne(Wrappers.<ExecutionSegment>lambdaQuery()
                .isNull(ExecutionSegment::getEndedAt).isNull(ExecutionSegment::getVoidedAt));
    }

    private ExecutionSegment segment(long id, boolean replay) {
        var segment = segments.selectById(id);
        if (segment == null) {
            throw missing(replay, "找不到执行时段");
        }
        return segment;
    }

    private UnplannedActivity activity(long id, boolean replay) {
        var activity = activities.selectById(id);
        if (activity == null) {
            throw missing(replay, "找不到计划外活动");
        }
        return activity;
    }

    private CurrentItem currentItem(long id) {
        return items.currentItem(id).orElseThrow(() -> items.exists(id)
                ? new BusinessException(CONFLICT, PLAN_ITEM_NOT_IN_CURRENT_PLAN, "该计划项已不在当前计划中")
                : missing(false, "找不到计划项"));
    }

    private PlanItemExecution execution(long id, Instant now) {
        var record = executions.selectById(id);
        if (record == null) {
            record = emptyExecution(id, now);
            executions.insert(record);
        }
        return record;
    }

    private static PlanItemExecution emptyExecution(long id, Instant now) {
        var record = new PlanItemExecution();
        record.setPlanItemId(id);
        record.setStatus(NOT_STARTED);
        record.setVersion(0L);
        record.setCreatedAt(now.toEpochMilli());
        record.setUpdatedAt(now.toEpochMilli());
        return record;
    }

    private void changeExecutionStatus(PlanItemExecution record, ExecutionStatus status, long operation, Instant now) {
        var change = new Change("status", record.getStatus(), status);
        long id = record.getPlanItemId();
        long version = record.getVersion() + 1;
        if (revise(operation, PLAN_EXECUTION, id, version, List.of(change))) {
            executions.update(Wrappers.<PlanItemExecution>lambdaUpdate().eq(PlanItemExecution::getPlanItemId, id)
                    .set(PlanItemExecution::getStatus, status).set(PlanItemExecution::getVersion, version)
                    .set(PlanItemExecution::getUpdatedAt, now.toEpochMilli()));
        }
    }

    private void startExecutionIfNeeded(PlanItemExecution record, long operation, Instant now) {
        if (record.getStatus() == NOT_STARTED) {
            changeExecutionStatus(record, IN_PROGRESS, operation, now);
        }
    }

    private long insertSegment(Long planId, Long activityId, LocalDate date, SegmentRange range,
                               long operation, Instant now) {
        long start = range.start().toEpochMilli();
        Long end = range.end() == null ? null : range.end().toEpochMilli();
        requireNoOverlap(overlaps(start, end, null));
        var segment = new ExecutionSegment();
        segment.setId(nextId(segment));
        segment.setPlanItemId(planId);
        segment.setUnplannedActivityId(activityId);
        segment.setBusinessDate(date.toString());
        segment.setStartedAt(start);
        segment.setEndedAt(end);
        segment.setVersion(0L);
        segment.setCreatedAt(now.toEpochMilli());
        segment.setUpdatedAt(now.toEpochMilli());
        segments.insert(segment);
        audit.revision(operation, SEGMENT, segment.getId(), 0, "startedAt", null, offset(start));
        if (end != null) {
            audit.revision(operation, SEGMENT, segment.getId(), 0, "endedAt", null, offset(end));
        }
        return segment.getId();
    }

    private void stopForSwitch(String boundId, long operation, Instant now) {
        var active = running();
        bindRunningTimer(active, boundId, SEGMENT_OVERLAP);
        if (active != null) {
            stop(active, now, operation, now);
        }
    }

    private void bindRunningTimer(ExecutionSegment active, String boundId, ProblemCode whenMissing) {
        if (boundId == null && active != null) {
            throw timerConflict(whenMissing, active);
        }
        if (boundId != null && (active == null || !Long.toString(active.getId()).equals(boundId))) {
            throw timerConflict(RUNNING_TIMER_CHANGED, running());
        }
    }

    private void stop(ExecutionSegment segment, Instant end, long operation, Instant now) {
        checkEnd(Instant.ofEpochMilli(segment.getStartedAt()), end, now);
        long id = segment.getId();
        long endAt = end.toEpochMilli();
        requireNoOverlap(overlaps(segment.getStartedAt(), endAt, id));
        long version = segment.getVersion() + 1;
        segments.update(Wrappers.<ExecutionSegment>lambdaUpdate().eq(ExecutionSegment::getId, id)
                .set(ExecutionSegment::getEndedAt, endAt).set(ExecutionSegment::getVersion, version)
                .set(ExecutionSegment::getUpdatedAt, now.toEpochMilli()));
        audit.revision(operation, SEGMENT, id, version, "endedAt", null, offset(endAt));
    }

    private void changeSegmentVoid(ExecutionSegment segment, String source, long operation, Instant now) {
        long id = segment.getId();
        long version = segment.getVersion() + 1;
        segments.update(Wrappers.<ExecutionSegment>lambdaUpdate().eq(ExecutionSegment::getId, id)
                .set(ExecutionSegment::getVoidedAt, source == null ? null : now.toEpochMilli())
                .set(ExecutionSegment::getVoidSource, source).set(ExecutionSegment::getVersion, version)
                .set(ExecutionSegment::getUpdatedAt, now.toEpochMilli()));
        audit.revision(operation, SEGMENT, id, version, "voided", segment.getVoidedAt() != null, source != null);
    }

    private List<ExecutionSegment> overlaps(long start, Long end, Long excludedId) {
        return segments.selectList(Wrappers.<ExecutionSegment>lambdaQuery().isNull(ExecutionSegment::getVoidedAt)
                .ne(excludedId != null, ExecutionSegment::getId, excludedId)
                .lt(end != null, ExecutionSegment::getStartedAt, end)
                .and(query -> query.isNull(ExecutionSegment::getEndedAt).or().gt(ExecutionSegment::getEndedAt, start)));
    }

    private void requireNoOverlap(Collection<ExecutionSegment> conflicts) {
        if (!conflicts.isEmpty()) {
            var details = conflictViews(conflicts);
            throw new BusinessException(CONFLICT, SEGMENT_OVERLAP, "提交的时段与有效执行时段重叠",
                    problem -> problem.setSegmentConflicts(details));
        }
    }

    private List<SegmentConflict> conflictViews(Collection<ExecutionSegment> records) {
        return records.stream().map(this::segmentView)
                .map(view -> new SegmentConflict(view.getSegmentId(),
                        SegmentConflict.StateEnum.valueOf(view.getState().name()),
                        SegmentConflict.OwnerTypeEnum.valueOf(view.getOwnerType().name()),
                        view.getOwnerId(), view.getOwnerName(), view.getBusinessDate(), view.getStartedAt())
                        .endedAt(view.getEndedAt().orElse(null)))
                .distinct()
                .sorted(Comparator.comparing((SegmentConflict conflict) ->
                                conflict.getState() != SegmentConflict.StateEnum.RUNNING)
                        .thenComparing(SegmentConflict::getStartedAt).thenComparing(SegmentConflict::getSegmentId))
                .toList();
    }

    private BusinessException timerConflict(ProblemCode code, ExecutionSegment timer) {
        var details = timer == null ? List.<SegmentConflict>of() : conflictViews(List.of(timer));
        return new BusinessException(CONFLICT, code, "请核对当前运行中的计时",
                problem -> problem.setSegmentConflicts(details));
    }

    private ExecutionSegmentVO segmentView(ExecutionSegment segment) {
        if (segment.getPlanItemId() != null) {
            return segmentView(segment, items.title(segment.getPlanItemId()).orElse("生活计划项"));
        }
        return segmentView(segment, activity(segment.getUnplannedActivityId(), false).getName());
    }

    private static ExecutionSegmentVO segmentView(ExecutionSegment segment, String name) {
        boolean planned = segment.getPlanItemId() != null;
        return new ExecutionSegmentVO(Long.toString(segment.getId()), segment.getVersion(),
                planned ? SegmentOwnerType.PLAN_ITEM : SegmentOwnerType.UNPLANNED_ACTIVITY,
                Long.toString(planned ? segment.getPlanItemId() : segment.getUnplannedActivityId()),
                name, LocalDate.parse(segment.getBusinessDate()), offset(segment.getStartedAt()),
                offset(segment.getEndedAt()), segment.getEndedAt() == null ? SegmentState.RUNNING : SegmentState.ENDED,
                segment.getVoidedAt() != null, segment.getVoidSource() == null ? null
                        : ExecutionSegmentVO.VoidSourceEnum.valueOf(segment.getVoidSource()));
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, LocalDate today) {
        LocalDate date = LocalDate.parse(activity.getBusinessDate());
        boolean voided = activity.getVoidedAt() != null;
        String id = Long.toString(activity.getId());
        var records = activitySegments(activity.getId());
        var allowed = new ArrayList<UnplannedActivityAction>();
        var blocked = new ArrayList<UnplannedActivityBlockedActionVO>();
        if (voided) {
            allowed.add(UnplannedActivityAction.RESTORE);
        } else {
            allowed.add(UnplannedActivityAction.EDIT);
            allowed.add(UnplannedActivityAction.ADD_SEGMENT);
            boolean running = records.stream().anyMatch(s -> s.getEndedAt() == null && s.getVoidedAt() == null);
            if (running) {
                allowed.add(UnplannedActivityAction.STOP_TIMER);
                blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.VOID,
                        UnplannedActivityBlockReason.TIMER_RUNNING));
            } else {
                if (date.equals(today)) {
                    allowed.add(UnplannedActivityAction.START_TIMER);
                }
                allowed.add(UnplannedActivityAction.VOID);
            }
        }
        var result = new UnplannedActivityVO(id, date, activity.getVersion(), activity.getName(),
                schedule.tagRef(Long.toString(activity.getActivityTagId())),
                records.stream().map(segment -> segmentView(segment, activity.getName())).toList(),
                actualSeconds(records), null, null, null, voided, allowed, blocked);
        result.note(noteView(activity.getNote(), activity.getNoteVoidedAt()));
        return result;
    }

    private static ExecutionNoteVO noteView(String note, Long voidedAt) {
        return note == null ? null : new ExecutionNoteVO(note, voidedAt != null);
    }

    private static Integer actualSeconds(List<ExecutionSegment> records) {
        var elapsed = records.stream().filter(s -> s.getVoidedAt() == null && s.getEndedAt() != null)
                .mapToLong(s -> s.getEndedAt() - s.getStartedAt()).reduce(Long::sum);
        return elapsed.isEmpty() ? null : Math.toIntExact(elapsed.getAsLong() / 1000);
    }

    private void checkVersion(String entity, long id, long version, long baseVersion, boolean exact,
                              List<Change> changes) {
        if (version == baseVersion) {
            return;
        }
        var fields = new ArrayList<VersionConflictField>();
        for (var change : changes) {
            audit.source(entity, id, change.field(), baseVersion).ifPresent(source ->
                    fields.add(new VersionConflictField(change.field(), fieldValue(change.field(), change.before()), source)
                            .proposedValue(fieldValue(change.field(), change.after()))));
        }
        if (exact || baseVersion > version || !fields.isEmpty()) {
            throw new BusinessException(CONFLICT, VERSION_CONFLICT, "记录已经更新，请读取最新内容",
                    problem -> problem.setVersionConflict(
                            new VersionConflict(version, VersionConflict.OperationEnum.MODIFY, fields)));
        }
    }

    private boolean revise(long operation, String entity, long id, long version, List<Change> changes) {
        boolean changed = false;
        for (var change : changes) {
            if (!Objects.equals(change.before(), change.after())) {
                audit.revision(operation, entity, id, version, change.field(), change.before(), change.after());
                changed = true;
            }
        }
        return changed;
    }

    private FieldValue fieldValue(String field, Object value) {
        if (field.equals("activityTagId") && value instanceof String id) {
            var tag = schedule.tagRef(id);
            return new FieldValue(FieldValueType.REFERENCE)
                    .reference(new PreviewRefVO(RefTargetType.ACTIVITY_TAG, id, tag.getName(), false));
        }
        return switch (value) {
            case null -> null;
            case ExecutionStatus status -> new FieldValue(FieldValueType.ENUM).enumValue(status.name());
            case Boolean flag -> new FieldValue(FieldValueType.BOOLEAN)._boolean(flag);
            case OffsetDateTime time -> new FieldValue(FieldValueType.INSTANT).instant(time);
            case TimeRange range -> new FieldValue(FieldValueType.TIME_RANGE).timeRange(range);
            case String text -> new FieldValue(FieldValueType.TEXT).text(text);
            default -> throw new IllegalArgumentException("Unsupported execution field value");
        };
    }

    private Long enabledTag(String id) {
        try {
            var tag = schedule.tag(id);
            if (tag.getDisabledAt().orElse(null) == null) {
                return Long.valueOf(tag.getActivityTagId());
            }
        } catch (NumberFormatException invalidId) {
            throw unavailableTag();
        } catch (BusinessException unavailable) {
            if (unavailable.problem().getCode() != NOT_FOUND) {
                throw unavailable;
            }
        }
        throw unavailableTag();
    }

    private static BusinessException unavailableTag() {
        return new BusinessException(UNPROCESSABLE_CONTENT, ACTIVITY_TAG_UNAVAILABLE, "请选择已启用的活动标签");
    }

    private static String activityName(String name) {
        if (name.isBlank() || name.codePoints().allMatch(c -> Character.isWhitespace(c) || Character.isSpaceChar(c))) {
            throw invalid("name", "请输入计划外活动名称");
        }
        return name.strip();
    }

    private static BusinessException invalid(String field, String message) {
        return new BusinessException(BAD_REQUEST, VALIDATION_FAILED, message,
                problem -> problem.setFieldErrors(List.of(new FieldError(field, message))));
    }

    private static BusinessException missing(boolean replay, String message) {
        return new BusinessException(replay ? GONE : org.springframework.http.HttpStatus.NOT_FOUND,
                replay ? RESOURCE_DELETED : NOT_FOUND, message);
    }

    private static void requireVoidState(Long voidedAt, boolean voiding) {
        if (voiding) {
            requireActive(voidedAt);
        } else if (voidedAt == null) {
            throw new BusinessException(CONFLICT, RECORD_NOT_VOIDED, "记录尚未作废");
        }
    }

    private static void requireActive(Long voidedAt) {
        if (voidedAt != null) {
            throw new BusinessException(CONFLICT, RECORD_VOIDED, "记录已作废，请先撤销作废");
        }
    }

    private static void requireNote(String note) {
        if (note == null) {
            throw missing(false, "找不到执行备注");
        }
    }

    private static void ensureOpen(LocalDate date, LocalDate today) {
        if (date.isAfter(today)) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, DATE_NOT_OPEN, "该业务日期尚未开始");
        }
    }

    private void requireCurrentDate(LocalDate date, Instant now) {
        if (!date.equals(days.currentDate(now))) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, START_OUTSIDE_BUSINESS_DATE, "仅可为当前业务日期开始计时");
        }
    }

    private SegmentRange resolve(TimeRangeDTO request, Day day, Instant now) {
        return validateRange(days.resolve(request.getStart(), day.zone()), days.resolve(request.getEnd(), day.zone()), day, now);
    }

    private static Instant keepOriginalPrecision(Instant submitted, long originalMillis) {
        Instant original = Instant.ofEpochMilli(originalMillis);
        return submitted.equals(original.truncatedTo(ChronoUnit.MINUTES)) ? original : submitted;
    }

    private static SegmentRange validateRange(Instant start, Instant end, Day day, Instant now) {
        if (start.isBefore(day.start()) || !start.isBefore(day.end())) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, START_OUTSIDE_BUSINESS_DATE, "开始时刻须属于记录的业务日期");
        }
        checkEnd(start, end, now);
        return new SegmentRange(start, end);
    }

    private static void checkEnd(Instant start, Instant end, Instant now) {
        if (end.toEpochMilli() <= start.toEpochMilli() || end.isAfter(now)) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, INVALID_TIME_RANGE, "结束时刻须晚于开始时刻且不晚于当前时刻");
        }
    }

    private static OffsetDateTime offset(Long milliseconds) {
        return milliseconds == null ? null : Instant.ofEpochMilli(milliseconds).atOffset(ZoneOffset.UTC);
    }

    private Instant now() {
        return Instant.ofEpochMilli(clock.millis());
    }

    private long nextId(Object record) {
        return ids.nextId(record).longValue();
    }

    private record Change(String field, Object before, Object after) {}
    private record SegmentRange(Instant start, Instant end) {}
}
