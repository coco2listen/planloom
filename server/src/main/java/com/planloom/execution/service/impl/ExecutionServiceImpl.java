package com.planloom.execution.service.impl;

import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.FieldValueType;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.SegmentConflict;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.exception.VersionConflictField;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.service.DayPlanItemLookupService.CurrentItem;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.PlanItemExecutionMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.dto.CreatePlanItemSegmentDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivitySegmentDTO;
import com.planloom.execution.model.dto.StartPlanItemTimerDTO;
import com.planloom.execution.model.dto.StartUnplannedActivityTimerDTO;
import com.planloom.execution.model.dto.StopTimerDTO;
import com.planloom.execution.model.dto.UpdateExecutionSegmentDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.UpdateUnplannedActivityDTO;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.PlanItemExecution;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.model.enums.ExecutionFact;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.enums.SegmentVoidSource;
import com.planloom.execution.model.enums.UnplannedActivityAction;
import com.planloom.execution.model.enums.UnplannedActivityBlockReason;
import com.planloom.execution.model.vo.ExecutionNoteVO;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.execution.model.vo.UnplannedActivityBlockedActionVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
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
import java.util.OptionalLong;
import java.util.Set;
import java.util.function.Function;
import java.util.function.LongFunction;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_UNAVAILABLE;
import static com.planloom.common.exception.ProblemCode.DATE_NOT_OPEN;
import static com.planloom.common.exception.ProblemCode.EXECUTION_NOT_RESUMED;
import static com.planloom.common.exception.ProblemCode.EXECUTION_STATUS_INCONSISTENT;
import static com.planloom.common.exception.ProblemCode.FIELD_NOT_APPLICABLE;
import static com.planloom.common.exception.ProblemCode.INVALID_TIME_RANGE;
import static com.planloom.common.exception.ProblemCode.NOT_FOUND;
import static com.planloom.common.exception.ProblemCode.NOT_LINKED_TO_TASK;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_NOT_IN_CURRENT_PLAN;
import static com.planloom.common.exception.ProblemCode.RECORD_NOT_VOIDED;
import static com.planloom.common.exception.ProblemCode.RECORD_VOIDED;
import static com.planloom.common.exception.ProblemCode.REFERENCE_INVALID;
import static com.planloom.common.exception.ProblemCode.RESOURCE_DELETED;
import static com.planloom.common.exception.ProblemCode.RUNNING_TIMER_CHANGED;
import static com.planloom.common.exception.ProblemCode.SEGMENT_OVERLAP;
import static com.planloom.common.exception.ProblemCode.START_OUTSIDE_BUSINESS_DATE;
import static com.planloom.common.exception.ProblemCode.TIMER_RUNNING;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static com.planloom.common.exception.ProblemCode.VERSION_CONFLICT;
import static com.planloom.execution.model.enums.ExecutionStatus.COMPLETED;
import static com.planloom.execution.model.enums.ExecutionStatus.INCOMPLETE;
import static com.planloom.execution.model.enums.ExecutionStatus.IN_PROGRESS;
import static com.planloom.execution.model.enums.ExecutionStatus.NOT_STARTED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.GONE;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT;

/**
 * 维护执行层与计划外活动，并在写事务中校验全局计时及执行时段冲突。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExecutionServiceImpl implements ExecutionService {
    /**
     * 计划项执行层在字段修订历史中的实体类型。
     */
    private static final String PLAN_EXECUTION = "PLAN_ITEM_EXECUTION";
    /**
     * 计划外活动在审计与幂等记录中的实体类型。
     */
    private static final String ACTIVITY = "UNPLANNED_ACTIVITY";
    /**
     * 活动标签标识在字段修订与版本冲突中的字段名。
     */
    private static final String ACTIVITY_TAG_ID_FIELD = "activityTagId";
    /**
     * 执行时段在审计与幂等记录中的实体类型。
     */
    private static final String SEGMENT = "EXECUTION_SEGMENT";
    /**
     * 执行时段单独作废时持久化的作废来源。
     */
    private static final String SELF_VOIDED = "SELF";
    /**
     * 时段随计划外活动作废时持久化的作废来源。
     */
    private static final String ACTIVITY_VOIDED = "ACTIVITY";

    private final AuditService audit;
    private final BusinessDayService days;
    private final Clock clock;
    private final DayPlanItemLookupService items;
    private final ExecutionSegmentMapper segments;
    private final IdentifierGenerator ids;
    private final PlanItemExecutionMapper executions;
    private final ScheduleService schedule;
    private final UnplannedActivityMapper activities;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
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
        Map<Long, PlanItemExecution> states = executions.selectByIds(titles.keySet()).stream()
            .collect(Collectors.toMap(PlanItemExecution::getPlanItemId, Function.identity()));
        Map<Long, List<ExecutionSegment>> grouped = segments.selectList(Wrappers.<ExecutionSegment>query()
            .in("plan_item_id", titles.keySet())
            .orderByAsc("started_at", "id")).stream()
            .collect(Collectors.groupingBy(ExecutionSegment::getPlanItemId));
        Map<Long, PlanItemExecutionVO> result = HashMap.newHashMap(titles.size());
        titles.forEach(
            (id, title) -> result.put(id, executionView(states.get(id), grouped.getOrDefault(id, List.of()), title)));
        return result;
    }

    private PlanItemExecutionVO executionView(PlanItemExecution execution, List<ExecutionSegment> records,
        String title) {
        List<ExecutionSegmentVO> views = records.stream().map(segment -> segmentView(segment, title)).toList();
        ExecutionNoteVO note = execution == null ? null : noteView(execution.getNote(), execution.getNoteVoidedAt());
        return new PlanItemExecutionVO(actualSeconds(records), null, null, null, note, List.of(), views,
            execution == null ? NOT_STARTED : execution.getStatus(), execution == null ? 0L : execution.getVersion());
    }

    @Override
    public List<ExecutionFact> facts(long planItemId) {
        PlanItemExecution execution = executions.selectById(planItemId);
        ArrayList<ExecutionFact> facts = new ArrayList<>();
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
        List<UnplannedActivity> records = activities.selectList(Wrappers.<UnplannedActivity>query()
            .eq("business_date", date.toString())
            .orderByAsc("id"));
        if (records.isEmpty()) {
            return List.of();
        }
        List<Long> ids = records.stream().map(UnplannedActivity::getId).toList();
        Map<Long, List<ExecutionSegment>> byActivity = segments.selectList(Wrappers.<ExecutionSegment>query()
            .in("unplanned_activity_id", ids)
            .orderByAsc("started_at", "id")).stream()
            .collect(Collectors.groupingBy(ExecutionSegment::getUnplannedActivityId));
        Map<Long, ActivityTagRefVO> tags = schedule.tagReferences(records.stream()
            .map(UnplannedActivity::getActivityTagId).collect(Collectors.toSet()));
        return records.stream()
            .map(activity -> activityView(activity, currentDate, tags.get(activity.getActivityTagId()),
                byActivity.getOrDefault(activity.getId(), List.of()), mcp))
            .toList();
    }

    @Override
    public Optional<ExecutionSegmentVO> runningTimer() {
        return Optional.ofNullable(running()).map(this::segmentView);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO createUnplannedActivity(LocalDate date, String key, CreateUnplannedActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(key, "createUnplannedActivity", date, request, 201, ACTIVITY, now,
            id -> activityView(activity(id, true), today), operation -> {
                ensureOpen(date, today);
                if (request.taskId() != null) {
                    throw new BusinessException(UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "当前切片不支持关联任务");
                }
                if (request.review() != null) {
                    throw new BusinessException(UNPROCESSABLE_CONTENT, NOT_LINKED_TO_TASK, "标记为复习前需要关联任务");
                }
                Day day = days.fix(date);
                Long tag = enabledTag(request.activityTagId());
                String name = activityName(request.name());
                UnplannedActivity record = new UnplannedActivity();
                record.setId(nextId(record));
                record.setBusinessDate(date.toString());
                record.setName(name);
                record.setActivityTagId(tag);
                record.setNote(request.note());
                record.setVersion(0L);
                record.setCreatedAt(now.toEpochMilli());
                record.setUpdatedAt(now.toEpochMilli());
                activities.insert(record);
                audit.revision(operation, ACTIVITY, record.getId(), 0, "name", null, name);
                audit.revision(operation, ACTIVITY, record.getId(), 0, ACTIVITY_TAG_ID_FIELD, null, tag.toString());
                if (request.note() != null) {
                    audit.revision(operation, ACTIVITY, record.getId(), 0, "note", null, request.note());
                }
                if (request.timeRange() != null) {
                    insertSegment(
                        null,
                        record.getId(),
                        date,
                        resolve(request.timeRange(), day, now),
                        operation,
                        now);
                }
                return record.getId();
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO updateUnplannedActivity(long id, String key, UpdateUnplannedActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(key, "updateUnplannedActivity", id, request, 200, ACTIVITY, now,
            resource -> activityView(activity(resource, true), today), operation -> {
                UnplannedActivity record = activity(id, false);
                requireActive(record.getVoidedAt());
                if (request.taskId().isPresent() || request.review().isPresent()
                    || request.estimatedProgress().isPresent() || request.executionPosition().isPresent()
                    || request.issue().isPresent() || request.disposition().isPresent()) {
                    throw invalid("execution", "当前活动仅支持修改名称、活动标签和备注");
                }
                if (request.name() == null && request.activityTagId() == null && !request.note().isPresent()) {
                    throw invalid("name", "至少提交一个可修改字段");
                }
                ArrayList<Change> changes = new ArrayList<>();
                String name = record.getName();
                Long tag = record.getActivityTagId();
                String note = record.getNote();
                if (request.name() != null) {
                    name = activityName(request.name());
                    changes.add(new Change("name", record.getName(), name));
                }
                if (request.activityTagId() != null) {
                    tag = enabledTag(request.activityTagId());
                    changes
                        .add(new Change(ACTIVITY_TAG_ID_FIELD, record.getActivityTagId().toString(), tag.toString()));
                }
                if (request.note().isPresent()) {
                    requireActive(record.getNoteVoidedAt());
                    note = request.note().orElse(null);
                    changes.add(new Change("note", record.getNote(), note));
                }
                checkVersion(ACTIVITY, id, record.getVersion(), request.baseVersion(), false, changes);
                if (changes.stream().anyMatch(Change::changed)) {
                    record.setName(name);
                    record.setActivityTagId(tag);
                    record.setNote(note);
                    record.setUpdatedAt(now.toEpochMilli());
                    requireUpdated(record.getVersion(), activities.updateById(record));
                    revise(operation, ACTIVITY, id, record.getVersion(), changes);
                }
                return id;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO setActivityVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        String operationId = voided ? "voidUnplannedActivity" : "restoreUnplannedActivity";
        return write(key, operationId, id, request, 200, ACTIVITY, now,
            resource -> activityView(activity(resource, true), today), operation -> {
                UnplannedActivity record = activity(id, false);
                Change change = new Change("voided", record.getVoidedAt() != null, voided);
                checkVersion(ACTIVITY, id, record.getVersion(), request.baseVersion(), true, List.of(change));
                requireVoidState(record.getVoidedAt(), voided);
                List<ExecutionSegment> records = activitySegments(id);
                List<ExecutionSegment> selected = records.stream().filter(segment -> voided
                    ? segment.getVoidedAt() == null
                    : ACTIVITY_VOIDED.equals(segment.getVoidSource())).toList();
                if (voided) {
                    Optional<ExecutionSegment> activeTimer =
                        selected.stream().filter(segment -> segment.getEndedAt() == null).findFirst();
                    activeTimer.ifPresent(segment -> {
                        throw timerConflict(TIMER_RUNNING, segment);
                    });
                } else {
                    requireNoOverlap(restoreConflicts(selected));
                }
                record.setVoidedAt(voided ? now.toEpochMilli() : null);
                record.setUpdatedAt(now.toEpochMilli());
                requireUpdated(record.getVersion(), activities.updateById(record));
                revise(operation, ACTIVITY, id, record.getVersion(), List.of(change));
                for (ExecutionSegment segment : selected) {
                    changeSegmentVoid(segment, voided ? ACTIVITY_VOIDED : null, operation, now);
                }
                return id;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO setActivityNoteVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        String operationId = voided ? "voidUnplannedActivityNote" : "restoreUnplannedActivityNote";
        return write(key, operationId, id, request, 200, ACTIVITY, now,
            resource -> activityView(activity(resource, true), today), operation -> {
                UnplannedActivity record = activity(id, false);
                requireActive(record.getVoidedAt());
                requireNote(record.getNote());
                Change change = new Change("noteVoided", record.getNoteVoidedAt() != null, voided);
                checkVersion(ACTIVITY, id, record.getVersion(), request.baseVersion(), true, List.of(change));
                requireVoidState(record.getNoteVoidedAt(), voided);
                record.setNoteVoidedAt(voided ? now.toEpochMilli() : null);
                record.setUpdatedAt(now.toEpochMilli());
                requireUpdated(record.getVersion(), activities.updateById(record));
                revise(operation, ACTIVITY, id, record.getVersion(), List.of(change));
                return id;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemExecution(long id, String key, UpdatePlanItemExecutionDTO request) {
        Instant now = now();
        write(key, "updatePlanItemExecution", id, request, 200, PLAN_EXECUTION, now, resource -> resource,
            operation -> {
                currentItem(id);
                if (request.estimatedProgress().isPresent() || request.executionPosition().isPresent()
                    || request.issue().isPresent() || request.disposition().isPresent()) {
                    throw new BusinessException(UNPROCESSABLE_CONTENT, FIELD_NOT_APPLICABLE, "生活计划项仅支持修改备注");
                }
                if (!request.note().isPresent()) {
                    throw invalid("note", "至少提交一个可修改字段");
                }
                PlanItemExecution record = execution(id, now);
                requireActive(record.getNoteVoidedAt());
                String note = request.note().orElse(null);
                Change change = new Change("note", record.getNote(), note);
                checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.baseVersion(), false, List.of(change));
                if (change.changed()) {
                    record.setNote(note);
                    record.setUpdatedAt(now.toEpochMilli());
                    requireUpdated(record.getVersion(), executions.updateById(record));
                    revise(operation, PLAN_EXECUTION, id, record.getVersion(), List.of(change));
                }
                return id;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemStatus(long id, String key, UpdateExecutionStatusDTO request) {
        Instant now = now();
        write(key, "updatePlanItemExecutionStatus", id, request, 200, PLAN_EXECUTION, now, resource -> resource,
            operation -> {
                CurrentItem item = currentItem(id);
                ensureOpen(item.date(), days.currentDate(now));
                PlanItemExecution record = execution(id, now);
                Change change = new Change("status", record.getStatus(), request.status());
                checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.baseVersion(), false, List.of(change));
                ExecutionSegment active = running();
                if (active != null && ObjectUtil.notEqual(active.getPlanItemId(), id)) {
                    active = null;
                }
                if (request.status() == NOT_STARTED
                    && planSegments(id).stream().anyMatch(s -> s.getVoidedAt() == null)) {
                    throw new BusinessException(CONFLICT, EXECUTION_STATUS_INCONSISTENT, "已有有效的执行时段");
                }
                bindRunningTimer(active, request.stopRunningSegmentId(), TIMER_RUNNING);
                if (active != null) {
                    stop(active, now, operation, now);
                }
                changeExecutionStatus(record, request.status(), operation, now);
                return id;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void setPlanItemNoteVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        String operationId = voided ? "voidPlanItemNote" : "restorePlanItemNote";
        write(key, operationId, id, request, 200, PLAN_EXECUTION, now, resource -> resource, operation -> {
            currentItem(id);
            PlanItemExecution record = execution(id, now);
            requireNote(record.getNote());
            Change change = new Change("noteVoided", record.getNoteVoidedAt() != null, voided);
            checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.baseVersion(), true, List.of(change));
            requireVoidState(record.getNoteVoidedAt(), voided);
            record.setNoteVoidedAt(voided ? now.toEpochMilli() : null);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(record.getVersion(), executions.updateById(record));
            revise(operation, PLAN_EXECUTION, id, record.getVersion(), List.of(change));
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO startPlanItemTimer(long id, String key, StartPlanItemTimerDTO request) {
        Instant now = now();
        return writeSegment(key, "startPlanItemTimer", id, request, 201, now, operation -> {
            CurrentItem item = currentItem(id);
            requireCurrentDate(item.date(), now);
            PlanItemExecution record = execution(id, now);
            List<Change> changes = record.getStatus() == IN_PROGRESS ? List.<Change>of()
                : List.of(new Change("status", record.getStatus(), IN_PROGRESS));
            checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.baseVersion(), false, changes);
            boolean hasEnded = record.getStatus() == COMPLETED || record.getStatus() == INCOMPLETE;
            if (hasEnded && !Boolean.TRUE.equals(request.resumeExecution())) {
                throw new BusinessException(CONFLICT, EXECUTION_NOT_RESUMED, "请先确认恢复执行");
            }
            stopForSwitch(request.stopRunningSegmentId(), operation, now);
            long segmentId = insertSegment(id, null, item.date(), new SegmentRange(now, null), operation, now);
            changeExecutionStatus(record, IN_PROGRESS, operation, now);
            return segmentId;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO startActivityTimer(long id, String key, StartUnplannedActivityTimerDTO request) {
        Instant now = now();
        return writeSegment(key, "startUnplannedActivityTimer", id, request, 201, now, operation -> {
            UnplannedActivity record = activity(id, false);
            requireActive(record.getVoidedAt());
            LocalDate date = LocalDate.parse(record.getBusinessDate());
            requireCurrentDate(date, now);
            checkVersion(ACTIVITY, id, record.getVersion(), request.baseVersion(), false, List.of());
            stopForSwitch(request.stopRunningSegmentId(), operation, now);
            return insertSegment(null, id, date, new SegmentRange(now, null), operation, now);
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO stopTimer(long id, String key, StopTimerDTO request) {
        Instant now = now();
        return writeSegment(key, "stopTimer", id, request, 200, now, operation -> {
            ExecutionSegment record = segment(id, false);
            if (record.getEndedAt() != null || record.getVoidedAt() != null) {
                throw timerConflict(RUNNING_TIMER_CHANGED, running());
            }
            Instant end = request.endedAt() == null ? now : resolve(request.endedAt(),
                days.day(LocalDate.parse(record.getBusinessDate())).zone());
            Change change = new Change(
                "endedAt",
                offset(record.getEndedAt()),
                OffsetDateTime.ofInstant(end, ZoneOffset.UTC));
            checkVersion(SEGMENT, id, record.getVersion(), request.baseVersion(), true, List.of(change));
            stop(record, end, operation, now);
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO createPlanItemSegment(long id, String key, CreatePlanItemSegmentDTO request) {
        Instant now = now();
        return writeSegment(key, "createPlanItemExecutionSegment", id, request, 201, now, operation -> {
            CurrentItem item = currentItem(id);
            SegmentRange range = resolve(request.timeRange(), days.day(item.date()), now);
            PlanItemExecution execution = execution(id, now);
            List<Change> changes = execution.getStatus() == NOT_STARTED
                ? List.of(new Change("status", NOT_STARTED, IN_PROGRESS)) : List.<Change>of();
            checkVersion(PLAN_EXECUTION, id, execution.getVersion(), request.baseVersion(), false, changes);
            long segmentId = insertSegment(id, null, item.date(), range, operation, now);
            startExecutionIfNeeded(execution, operation, now);
            return segmentId;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO createActivitySegment(long id, String key, CreateUnplannedActivitySegmentDTO request) {
        Instant now = now();
        return writeSegment(key, "createUnplannedActivityExecutionSegment", id, request, 201, now, operation -> {
            UnplannedActivity record = activity(id, false);
            requireActive(record.getVoidedAt());
            LocalDate date = LocalDate.parse(record.getBusinessDate());
            return insertSegment(null, id, date, resolve(request.timeRange(), days.day(date), now), operation, now);
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO updateSegment(long id, String key, UpdateExecutionSegmentDTO request) {
        Instant now = now();
        return writeSegment(key, "updateExecutionSegment", id, request, 200, now, operation -> {
            ExecutionSegment record = segment(id, false);
            requireActive(record.getVoidedAt());
            if (record.getEndedAt() == null) {
                throw timerConflict(TIMER_RUNNING, record);
            }
            Day day = days.day(LocalDate.parse(record.getBusinessDate()));
            Instant start = keepOriginalPrecision(resolve(request.timeRange().start(), day.zone()),
                record.getStartedAt());
            Instant end = keepOriginalPrecision(resolve(request.timeRange().end(), day.zone()),
                record.getEndedAt());
            SegmentRange range = validateRange(start, end, day, now);
            Change change = new Change("timeRange",
                new TimeRange(offset(record.getStartedAt()), offset(record.getEndedAt())),
                new TimeRange(offset(range.start().toEpochMilli()), offset(range.end().toEpochMilli())));
            checkVersion(SEGMENT, id, record.getVersion(), request.baseVersion(), true, List.of(change));
            requireNoOverlap(overlaps(range.start().toEpochMilli(), range.end().toEpochMilli(), id));
            if (change.changed()) {
                record.setStartedAt(range.start().toEpochMilli());
                record.setEndedAt(range.end().toEpochMilli());
                record.setUpdatedAt(now.toEpochMilli());
                requireUpdated(record.getVersion(), segments.updateById(record));
                revise(operation, SEGMENT, id, record.getVersion(), List.of(change));
            }
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO setSegmentVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        String operationId = voided ? "voidExecutionSegment" : "restoreExecutionSegment";
        return writeSegment(key, operationId, id, request, 200, now, operation -> {
            ExecutionSegment record = segment(id, false);
            Change change = new Change("voided", record.getVoidedAt() != null, voided);
            checkVersion(SEGMENT, id, record.getVersion(), request.baseVersion(), true, List.of(change));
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

    /**
     * 先检查幂等记录，命中时按记录的标识读回当前资源，避免重复执行写入。
     */
    private <T> T write(String key, String operationId, Object scope, Object request, int status, String resourceType,
        Instant now, LongFunction<T> readBack, LongFunction<Long> mutation) {
        AuditService.Replay<T> existing = audit.replay(
            key,
            operationId,
            false,
            request,
            scope,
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
        return write(
            key,
            operationId,
            scope,
            request,
            status,
            SEGMENT,
            now,
            id -> segmentView(segment(id, true)),
            mutation);
    }

    private List<ExecutionSegment> planSegments(long id) {
        return segments.selectList(Wrappers.<ExecutionSegment>query()
            .eq("plan_item_id", id).orderByAsc("started_at", "id"));
    }

    private List<ExecutionSegment> activitySegments(long id) {
        return segments.selectList(Wrappers.<ExecutionSegment>query()
            .eq("unplanned_activity_id", id).orderByAsc("started_at", "id"));
    }

    private ExecutionSegment running() {
        return segments.selectOne(Wrappers.<ExecutionSegment>query()
            .isNull("ended_at").isNull("voided_at"));
    }

    private ExecutionSegment segment(long id, boolean replay) {
        ExecutionSegment segment = segments.selectById(id);
        if (segment == null) {
            throw missing(replay, "找不到执行时段");
        }
        return segment;
    }

    private UnplannedActivity activity(long id, boolean replay) {
        UnplannedActivity activity = activities.selectById(id);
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
        PlanItemExecution record = executions.selectById(id);
        if (record == null) {
            record = emptyExecution(id, now);
            executions.insert(record);
        }
        return record;
    }

    private static PlanItemExecution emptyExecution(long id, Instant now) {
        PlanItemExecution record = new PlanItemExecution();
        record.setPlanItemId(id);
        record.setStatus(NOT_STARTED);
        record.setVersion(0L);
        record.setCreatedAt(now.toEpochMilli());
        record.setUpdatedAt(now.toEpochMilli());
        return record;
    }

    private void changeExecutionStatus(PlanItemExecution record, ExecutionStatus status, long operation, Instant now) {
        Change change = new Change("status", record.getStatus(), status);
        long id = record.getPlanItemId();
        if (change.changed()) {
            record.setStatus(status);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(record.getVersion(), executions.updateById(record));
            revise(operation, PLAN_EXECUTION, id, record.getVersion(), List.of(change));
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
        ExecutionSegment segment = new ExecutionSegment();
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
        ExecutionSegment active = running();
        bindRunningTimer(active, boundId, SEGMENT_OVERLAP);
        if (active != null) {
            stop(active, now, operation, now);
        }
    }

    /**
     * 按用户提交的计时标识确认是否仍可切换，避免停止期间由其他操作开启的计时。
     */
    private void bindRunningTimer(ExecutionSegment active, String boundId, ProblemCode whenMissing) {
        if (boundId == null && active != null) {
            throw timerConflict(whenMissing, active);
        }
        String activeId = active == null ? null : Long.toString(active.getId());
        if (boundId != null && !boundId.equals(activeId)) {
            throw timerConflict(RUNNING_TIMER_CHANGED, running());
        }
    }

    private void stop(ExecutionSegment segment, Instant end, long operation, Instant now) {
        checkEnd(Instant.ofEpochMilli(segment.getStartedAt()), end, now);
        long id = segment.getId();
        long endAt = end.toEpochMilli();
        requireNoOverlap(overlaps(segment.getStartedAt(), endAt, id));
        segment.setEndedAt(endAt);
        segment.setUpdatedAt(now.toEpochMilli());
        requireUpdated(segment.getVersion(), segments.updateById(segment));
        audit.revision(operation, SEGMENT, id, segment.getVersion(), "endedAt", null, offset(endAt));
    }

    private void changeSegmentVoid(ExecutionSegment segment, String source, long operation, Instant now) {
        long id = segment.getId();
        boolean wasVoided = segment.getVoidedAt() != null;
        segment.setVoidedAt(source == null ? null : now.toEpochMilli());
        segment.setVoidSource(source);
        segment.setUpdatedAt(now.toEpochMilli());
        requireUpdated(segment.getVersion(), segments.updateById(segment));
        audit.revision(operation, SEGMENT, id, segment.getVersion(), "voided", wasVoided, source != null);
    }

    private List<ExecutionSegment> overlaps(long start, Long end, Long excludedId) {
        return segments.selectList(Wrappers.<ExecutionSegment>query().isNull("voided_at")
            .ne(excludedId != null, "id", excludedId)
            .lt(end != null, "started_at", end)
            .and(query -> query.isNull("ended_at").or().gt("ended_at", start)));
    }

    private List<ExecutionSegment> restoreConflicts(List<ExecutionSegment> selected) {
        if (selected.isEmpty()) {
            return List.of();
        }
        // 已作废的候选时段不会出现在有效时段查询中。先取整体时间窗口，再排除中间的空档。
        long start = selected.stream().mapToLong(ExecutionSegment::getStartedAt).min().orElseThrow();
        Long end = selected.stream().anyMatch(segment -> segment.getEndedAt() == null) ? null
            : selected.stream().mapToLong(ExecutionSegment::getEndedAt).max().orElseThrow();
        return overlaps(start, end, null).stream()
            .filter(candidate -> selected.stream()
                .anyMatch(segment -> (segment.getEndedAt() == null || candidate.getStartedAt() < segment.getEndedAt())
                    && (candidate.getEndedAt() == null || candidate.getEndedAt() > segment.getStartedAt())))
            .toList();
    }

    private void requireNoOverlap(Collection<ExecutionSegment> conflicts) {
        if (!conflicts.isEmpty()) {
            List<SegmentConflict> details = conflictViews(conflicts);
            throw new BusinessException(CONFLICT, SEGMENT_OVERLAP, "提交的时段与有效执行时段重叠",
                problem -> problem.setSegmentConflicts(details));
        }
    }

    private List<SegmentConflict> conflictViews(Collection<ExecutionSegment> records) {
        Set<Long> planIds = records.stream().map(ExecutionSegment::getPlanItemId)
            .filter(Objects::nonNull).collect(Collectors.toSet());
        Set<Long> activityIds = records.stream().map(ExecutionSegment::getUnplannedActivityId)
            .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> titles = items.titles(planIds);
        Map<Long, String> names = activityIds.isEmpty() ? Map.of() : activities.selectByIds(activityIds).stream()
            .collect(Collectors.toMap(UnplannedActivity::getId, UnplannedActivity::getName));
        return records.stream().map(record -> segmentView(record, record.getPlanItemId() == null
            ? names.get(record.getUnplannedActivityId()) : titles.getOrDefault(record.getPlanItemId(), "生活计划项")))
            .map(view -> new SegmentConflict(
                view.segmentId(),
                SegmentConflict.StateEnum.valueOf(view.state().name()),
                SegmentConflict.OwnerTypeEnum.valueOf(view.ownerType().name()),
                view.ownerId(),
                view.ownerName(),
                view.businessDate(),
                view.startedAt(),
                view.endedAt()))
            .distinct()
            .sorted(Comparator
                .comparing((SegmentConflict conflict) -> conflict.state() != SegmentConflict.StateEnum.RUNNING)
                .thenComparing(SegmentConflict::startedAt).thenComparing(SegmentConflict::segmentId))
            .toList();
    }

    private BusinessException timerConflict(ProblemCode code, ExecutionSegment timer) {
        List<SegmentConflict> details = timer == null ? List.<SegmentConflict>of() : conflictViews(List.of(timer));
        return new BusinessException(CONFLICT, code, "请核对当前运行中的计时",
            problem -> problem.setSegmentConflicts(details));
    }

    private ExecutionSegmentVO segmentView(ExecutionSegment segment) {
        if (segment.getPlanItemId() != null) {
            return segmentView(segment,
                items.titles(Set.of(segment.getPlanItemId())).getOrDefault(segment.getPlanItemId(), "生活计划项"));
        }
        return segmentView(segment, activity(segment.getUnplannedActivityId(), false).getName());
    }

    private static ExecutionSegmentVO segmentView(ExecutionSegment segment, String name) {
        boolean planned = segment.getPlanItemId() != null;
        return new ExecutionSegmentVO(
            LocalDate.parse(segment.getBusinessDate()),
            offset(segment.getEndedAt()),
            Long.toString(planned ? segment.getPlanItemId() : segment.getUnplannedActivityId()),
            name,
            planned ? SegmentOwnerType.PLAN_ITEM : SegmentOwnerType.UNPLANNED_ACTIVITY,
            Long.toString(segment.getId()),
            offset(segment.getStartedAt()),
            segment.getEndedAt() == null ? SegmentState.RUNNING : SegmentState.ENDED,
            segment.getVersion(),
            segment.getVoidSource() == null ? null
                : SegmentVoidSource.valueOf(segment.getVoidSource()),
            segment.getVoidedAt() != null);
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, LocalDate today) {
        return activityView(activity, today, schedule.tagRef(Long.toString(activity.getActivityTagId())),
            activitySegments(activity.getId()), false);
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, LocalDate today,
        ActivityTagRefVO tag, List<ExecutionSegment> records, boolean mcp) {
        LocalDate date = LocalDate.parse(activity.getBusinessDate());
        boolean voided = activity.getVoidedAt() != null;
        String id = Long.toString(activity.getId());
        ArrayList<UnplannedActivityAction> allowed = new ArrayList<>();
        ArrayList<UnplannedActivityBlockedActionVO> blocked = new ArrayList<>();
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
        return new UnplannedActivityVO(tag, actualSeconds(records),
            mcp ? List.of() : allowed, mcp ? List.of() : blocked, date, null, null, null, activity.getName(),
            noteView(activity.getNote(), activity.getNoteVoidedAt()),
            records.stream().map(segment -> segmentView(segment, activity.getName())).toList(), id,
            activity.getVersion(), voided);
    }

    private static ExecutionNoteVO noteView(String note, Long voidedAt) {
        return note == null ? null : new ExecutionNoteVO(note, voidedAt != null);
    }

    private static Integer actualSeconds(List<ExecutionSegment> records) {
        OptionalLong elapsed = records.stream().filter(s -> s.getVoidedAt() == null && s.getEndedAt() != null)
            .mapToLong(s -> s.getEndedAt() - s.getStartedAt()).reduce(Long::sum);
        return elapsed.isEmpty() ? null : Math.toIntExact(elapsed.getAsLong() / 1000);
    }

    private void checkVersion(String entity, long id, long version, long baseVersion, boolean exact,
        List<Change> changes) {
        if (version == baseVersion) {
            return;
        }
        ArrayList<VersionConflictField> fields = new ArrayList<>();
        for (Change change : changes) {
            audit.source(entity, id, change.field(), baseVersion)
                .ifPresent(source -> fields.add(new VersionConflictField(
                    change.field(),
                    fieldValue(change.field(), change.before()),
                    JsonNullable.of(fieldValue(change.field(), change.after())),
                    source)));
        }
        if (exact || baseVersion > version || !fields.isEmpty()) {
            throw new BusinessException(CONFLICT, VERSION_CONFLICT, "记录已经更新，请读取最新内容",
                problem -> problem.setVersionConflict(
                    new VersionConflict(version, VersionConflict.OperationEnum.MODIFY, fields)));
        }
    }

    private static void requireUpdated(long previousVersion, int affectedRows) {
        if (affectedRows != 1) {
            throw new BusinessException(CONFLICT, VERSION_CONFLICT, "记录已经更新，请读取最新内容",
                problem -> problem.setVersionConflict(
                    new VersionConflict(previousVersion, VersionConflict.OperationEnum.MODIFY, List.of())));
        }
    }

    private void revise(long operation, String entity, long id, long version, List<Change> changes) {
        changes.stream().filter(Change::changed).forEach(
            change -> audit.revision(operation, entity, id, version, change.field(), change.before(), change.after()));
    }

    private FieldValue fieldValue(String field, Object value) {
        if (ACTIVITY_TAG_ID_FIELD.equals(field) && value instanceof String id) {
            ActivityTagRefVO tag = schedule.tagRef(id);
            return new FieldValue(FieldValueType.REFERENCE)
                .setReference(new PreviewRefVO(RefTargetType.ACTIVITY_TAG, id, tag.name(), false));
        }
        return switch (value) {
            case null -> null;
            case ExecutionStatus status -> new FieldValue(FieldValueType.ENUM).setEnumValue(status.name());
            case Boolean flag -> new FieldValue(FieldValueType.BOOLEAN).setBooleanValue(flag);
            case OffsetDateTime time -> new FieldValue(FieldValueType.INSTANT).setInstant(time);
            case TimeRange range -> new FieldValue(FieldValueType.TIME_RANGE).setTimeRange(range);
            case String text -> new FieldValue(FieldValueType.TEXT).setText(text);
            default -> throw new IllegalArgumentException("Unsupported execution field value");
        };
    }

    private Long enabledTag(String id) {
        try {
            ActivityTagVO tag = schedule.tag(id);
            if (tag.disabledAt() == null) {
                return Long.valueOf(tag.activityTagId());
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
        if (name.codePoints().allMatch(c -> Character.isWhitespace(c) || Character.isSpaceChar(c))) {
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
        if (ObjectUtil.notEqual(date, days.currentDate(now))) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, START_OUTSIDE_BUSINESS_DATE, "仅可为当前业务日期开始计时");
        }
    }

    private Instant resolve(LocalDateTimeDTO value, ZoneId zone) {
        return days.resolve(value.local(), value.offsetMinutes().orElse(null), zone);
    }

    private SegmentRange resolve(TimeRangeDTO request, Day day, Instant now) {
        return validateRange(
            resolve(request.start(), day.zone()),
            resolve(request.end(), day.zone()),
            day,
            now);
    }

    /**
     * 客户端按分钟回传未更改的时刻时，保留原有秒和毫秒。
     */
    private static Instant keepOriginalPrecision(Instant submitted, long originalMillis) {
        Instant original = Instant.ofEpochMilli(originalMillis);
        return submitted.equals(original.truncatedTo(ChronoUnit.MINUTES)) ? original : submitted;
    }

    /**
     * 时段按开始时刻归入业务日，结束可跨日且不得晚于本次操作时刻。
     */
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

    /**
     * 用于字段级版本检查和审计的执行数据变更。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record Change(String field, Object before, Object after) {
        boolean changed() {
            return ObjectUtil.notEqual(before, after);
        }
    }

    /**
     * 解析后的执行时段范围，计时中可没有结束时刻。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record SegmentRange(Instant start, Instant end) {
    }
}
