package com.planloom.execution.service.impl;

import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.conditions.query.LambdaQueryChainWrapper;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.WriteReceipt;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.FieldValue;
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
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.model.vo.TaskRefVO;
import com.planloom.dayplan.service.DayPlanItemLookupService.CurrentItem;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.execution.converter.QuickFeedbackConverter;
import com.planloom.execution.mapper.DispositionMapper;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.PlanItemExecutionMapper;
import com.planloom.execution.mapper.QuickFeedbackMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.dto.RecordActivityResultDTO;
import com.planloom.execution.model.dto.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.CreatePlanItemSegmentDTO;
import com.planloom.execution.model.dto.CreateQuickFeedbackDTO;
import com.planloom.execution.model.dto.CreateScheduleActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivitySegmentDTO;
import com.planloom.execution.model.dto.DispositionDTO;
import com.planloom.execution.model.dto.StartPlanItemTimerDTO;
import com.planloom.execution.model.dto.StartUnplannedActivityTimerDTO;
import com.planloom.execution.model.dto.StopTimerDTO;
import com.planloom.execution.model.dto.UpdateDispositionDTO;
import com.planloom.execution.model.dto.UpdateExecutionSegmentDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.UpdateQuickFeedbackDTO;
import com.planloom.execution.model.dto.UpdateUnplannedActivityDTO;
import com.planloom.execution.model.entity.Disposition;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.PlanItemExecution;
import com.planloom.execution.model.entity.QuickFeedback;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.model.enums.ActivityExecutionResult;
import com.planloom.execution.model.enums.ExecutionFact;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.QuickFeedbackKind;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.enums.SegmentVoidSource;
import com.planloom.execution.model.enums.UnplannedActivityAction;
import com.planloom.execution.model.enums.UnplannedActivityBlockReason;
import com.planloom.execution.model.vo.DispositionVO;
import com.planloom.execution.model.vo.ExecutionNoteVO;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionWriteResultVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.execution.model.vo.UnplannedActivityBlockedActionVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.ExecutionWriteOperation;
import com.planloom.repetition.model.dto.ReviewRefDTO;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierPass;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.repetition.service.ReviewRoundQueryService.RoundDetails;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.EffectiveSlotVO;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.model.vo.TaskDetailVO.PredecessorVO;
import com.planloom.task.service.TaskCompletionService;
import com.planloom.task.service.TaskExecutionAttributionService;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.PlanTaskFacts;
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
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.function.LongFunction;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_HAS_REVIEW_PASS;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_UNAVAILABLE;
import static com.planloom.common.exception.ProblemCode.DATE_NOT_OPEN;
import static com.planloom.common.exception.ProblemCode.DISPOSITION_REQUIRES_TASK;
import static com.planloom.common.exception.ProblemCode.EXECUTION_DEPENDENCY_UNMET;
import static com.planloom.common.exception.ProblemCode.EXECUTION_NOT_RESUMED;
import static com.planloom.common.exception.ProblemCode.EXECUTION_STATUS_INCONSISTENT;
import static com.planloom.common.exception.ProblemCode.FIELD_NOT_APPLICABLE;
import static com.planloom.common.exception.ProblemCode.INVALID_TIME_RANGE;
import static com.planloom.common.exception.ProblemCode.NOT_FOUND;
import static com.planloom.common.exception.ProblemCode.NOT_LINKED_TO_TASK;
import static com.planloom.common.exception.ProblemCode.PLAN_ITEM_NOT_IN_CURRENT_PLAN;
import static com.planloom.common.exception.ProblemCode.QUICK_FEEDBACK_EXCLUSIVE;
import static com.planloom.common.exception.ProblemCode.QUICK_FEEDBACK_EXISTS;
import static com.planloom.common.exception.ProblemCode.RECORD_NOT_VOIDED;
import static com.planloom.common.exception.ProblemCode.RECORD_VOIDED;
import static com.planloom.common.exception.ProblemCode.REFERENCE_INVALID;
import static com.planloom.common.exception.ProblemCode.RESOURCE_DELETED;
import static com.planloom.common.exception.ProblemCode.RUNNING_TIMER_CHANGED;
import static com.planloom.common.exception.ProblemCode.SEGMENT_OVERLAP;
import static com.planloom.common.exception.ProblemCode.START_OUTSIDE_BUSINESS_DATE;
import static com.planloom.common.exception.ProblemCode.TIMER_RUNNING;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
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
    /** 复习关联在活动字段修订及版本冲突中的字段名。 */
    private static final String REVIEW_FIELD = "review";
    /** 处置意愿共用的承载记录修订字段。 */
    private static final String DISPOSITION_FIELD = "disposition";
    /** 计划项承载外键列。 */
    private static final String PLAN_ITEM_ID_COLUMN = "plan_item_id";
    /** 计划外活动承载外键列。 */
    private static final String ACTIVITY_ID_COLUMN = "unplanned_activity_id";
    /**
     * 执行时段在审计与幂等记录中的实体类型。
     */
    private static final String SEGMENT = "EXECUTION_SEGMENT";
    private static final String START_PLAN_ITEM_TIMER_OPERATION = "startPlanItemTimer";
    private static final String START_ACTIVITY_TIMER_OPERATION = "startUnplannedActivityTimer";
    private static final String STOP_TIMER_OPERATION = "stopTimer";
    /**
     * 执行时段单独作废时持久化的作废来源。
     */
    private static final String SELF_VOIDED = "SELF";
    /**
     * 时段随计划外活动作废时持久化的作废来源。
     */
    private static final String ACTIVITY_VOIDED = "ACTIVITY";

    /** 快捷反馈在审计及幂等记录中的资源类型。 */
    private static final String FEEDBACK = "QUICK_FEEDBACK";

    /** 执行备注的业务字段。 */
    private static final String NOTE_FIELD = "note";
    /** 执行备注的作废状态字段。 */
    private static final String NOTE_VOIDED_FIELD = "noteVoided";

    private final AuditService audit;
    private final BusinessDayService days;
    private final Clock clock;
    private final DayPlanItemLookupService items;
    private final TaskExecutionAttributionService attributions;
    private final ExecutionSegmentMapper segments;
    private final DispositionMapper dispositions;
    private final IdentifierGenerator ids;
    private final PlanItemExecutionMapper executions;
    private final ScheduleService schedule;
    private final UnplannedActivityMapper activities;
    private final QuickFeedbackMapper feedback;
    private final TaskQueryService taskQueries;
    private final TaskCompletionService taskCompletion;
    private final ReviewRoundQueryService reviewRounds;
    private final ReviewPassLookupService reviewPasses;

    @Override
    @Transactional(readOnly = true)
    public <S, R> ExecutionWriteResultVO readWriteResult(ExecutionWriteOperation<S, R> operation, S scope, String key,
        R request) {
        boolean committed = audit.replay(key, operation.operationId(), false, request, scope,
            saved -> saved.resourceId()) != null;
        return new ExecutionWriteResultVO(committed);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void initialize(long planItemId, Instant now) {
        executions.insert(emptyExecution(planItemId, now));
    }

    @Override
    public PlanItemExecutionVO planItemExecution(long planItemId, String title, LocalDate ownerDate) {
        return executionView(executions.selectById(planItemId), planSegments(planItemId), title, ownerDate,
            feedbackByItems(Set.of(planItemId)).getOrDefault(planItemId, List.of()),
            dispositionView(activeDisposition(PLAN_ITEM_ID_COLUMN, planItemId)),
            audit.source(PLAN_EXECUTION, planItemId, DISPOSITION_FIELD, -1).orElse(null));
    }

    @Override
    public Map<Long, PlanItemExecutionVO> planItemExecutions(Map<Long, String> titles, LocalDate ownerDate) {
        if (titles.isEmpty()) {
            return Map.of();
        }
        Map<Long, PlanItemExecution> states = executions.selectByIds(titles.keySet()).stream()
            .collect(Collectors.toMap(PlanItemExecution::getPlanItemId, Function.identity()));
        Map<Long, List<ExecutionSegment>> grouped = segments.selectList(Wrappers.<ExecutionSegment>query()
            .in("plan_item_id", titles.keySet())
            .orderByAsc("started_at", "id")).stream()
            .collect(Collectors.groupingBy(ExecutionSegment::getPlanItemId));
        Map<Long, List<QuickFeedbackVO>> byItem = feedbackByItems(titles.keySet());
        Map<Long, DispositionVO> byDisposition = dispositionViews(PLAN_ITEM_ID_COLUMN, titles.keySet(),
            Disposition::getPlanItemId);
        Map<Long, LastChange> dispositionSources = audit.latestFieldSources(PLAN_EXECUTION, titles.keySet(),
            DISPOSITION_FIELD);
        Map<Long, PlanItemExecutionVO> result = HashMap.newHashMap(titles.size());
        titles.forEach(
            (id, title) -> result.put(id, executionView(states.get(id), grouped.getOrDefault(id, List.of()), title,
                ownerDate, byItem.getOrDefault(id, List.of()), byDisposition.get(id), dispositionSources.get(id))));
        return result;
    }

    private PlanItemExecutionVO executionView(PlanItemExecution execution, List<ExecutionSegment> records,
        String title, LocalDate ownerDate, List<QuickFeedbackVO> quickFeedback, DispositionVO disposition,
        LastChange dispositionSource) {
        List<ExecutionSegmentVO> views = records.stream().map(segment -> segmentView(segment, title, ownerDate))
            .toList();
        ExecutionNoteVO note = execution == null ? null : noteView(execution.getNote(), execution.getNoteVoidedAt());
        return new PlanItemExecutionVO(actualSeconds(records), disposition, dispositionSource,
            execution == null ? null : execution.getEstimatedProgress(),
            execution == null ? null : execution.getExecutionPosition(),
            execution == null ? null : execution.getIssue(),
            note, quickFeedback, views,
            execution == null ? NOT_STARTED : execution.getStatus(),
            execution != null && execution.getStatus() == IN_PROGRESS ? timerPaused(records) : null,
            execution == null ? 0L : execution.getVersion());
    }

    @Override
    public List<ExecutionFact> facts(long planItemId) {
        PlanItemExecution execution = executions.selectById(planItemId);
        ArrayList<ExecutionFact> facts = new ArrayList<>();
        if (execution != null && execution.getStatus() != NOT_STARTED) {
            facts.add(ExecutionFact.STATUS);
        }
        if (hasActivePlanSegments(planItemId)) {
            facts.add(ExecutionFact.SEGMENT);
        }
        if (execution != null && execution.getNote() != null && execution.getNoteVoidedAt() == null) {
            facts.add(ExecutionFact.NOTE);
        }
        if (activeFeedback(planItemId).exists()) {
            facts.add(ExecutionFact.QUICK_FEEDBACK);
        }
        if (execution != null && execution.getEstimatedProgress() != null) {
            facts.add(ExecutionFact.ESTIMATED_PROGRESS);
        }
        if (execution != null && execution.getExecutionPosition() != null) {
            facts.add(ExecutionFact.EXECUTION_POSITION);
        }
        if (execution != null && execution.getIssue() != null) {
            facts.add(ExecutionFact.ISSUE);
        }
        if (activeDisposition(PLAN_ITEM_ID_COLUMN, planItemId) != null) {
            facts.add(ExecutionFact.DISPOSITION);
        }
        return List.copyOf(facts);
    }

    @Override
    public List<UnplannedActivityVO> unplannedActivities(LocalDate date, LocalDate currentDate, boolean mcp) {
        return unplannedActivities(date, date.equals(currentDate), true, mcp);
    }

    @Override
    public List<UnplannedActivityVO> unplannedActivitiesForReview(LocalDate date, boolean mcp) {
        return unplannedActivities(date, false, false, mcp);
    }

    private List<UnplannedActivityVO> unplannedActivities(
        LocalDate date, boolean allowNewTimer, boolean allowScheduleTimer, boolean mcp) {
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
        Map<Long, PlanTaskFacts> linkedTasks = taskQueries.historicalPlanFacts(records.stream()
            .map(UnplannedActivity::getTaskId).filter(Objects::nonNull).collect(Collectors.toSet()));
        Map<ReviewRoundKey, RoundDetails> reviewByKey = reviewRounds.rounds(records.stream()
            .map(ExecutionServiceImpl::reviewKey).filter(Objects::nonNull).collect(Collectors.toSet()), date);
        Map<Long, DispositionVO> byDisposition = dispositionViews(ACTIVITY_ID_COLUMN, ids,
            Disposition::getUnplannedActivityId);
        Map<Long, LastChange> dispositionSources = audit.latestFieldSources(ACTIVITY, ids, DISPOSITION_FIELD);
        Map<Long, CarrierPass> carried = mcp ? Map.of() : reviewPasses.activities(records.stream()
            .filter(record -> record.getReviewSequenceId() != null).map(UnplannedActivity::getId)
            .collect(Collectors.toSet()));
        return records.stream()
            .map(activity -> activityView(activity, allowNewTimer || allowScheduleTimer && scheduleBacked(activity),
                tags.get(activity.getActivityTagId()),
                byActivity.getOrDefault(activity.getId(), List.of()), linkedTasks, reviewByKey,
                byDisposition.get(activity.getId()), dispositionSources.get(activity.getId()),
                carried.get(activity.getId()), mcp))
            .toList();
    }

    @Override
    public Optional<ExecutionSegmentVO> runningTimer() {
        return Optional.ofNullable(running()).map(this::segmentView);
    }

    @Override
    public Optional<String> runningTimerRevision() {
        return Optional.ofNullable(running()).map(segment -> segment.getId() + ":" + segment.getVersion());
    }

    @Override
    public List<ExecutionSegmentVO> executionSegmentsOn(LocalDate date) {
        List<ExecutionSegment> records = segments.selectList(Wrappers.<ExecutionSegment>query()
            .eq("business_date", date.toString()).orderByAsc("started_at", "id"));
        return segmentViews(records);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO ensureScheduleActivity(LocalDate date, String key, CreateScheduleActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(key, "ensureScheduleActivity", date, request, 200, ACTIVITY, now,
            id -> activityView(activity(id, true), today), operation -> {
                Instant start = request.timeRange().startAt().toInstant();
                Instant end = request.timeRange().endAt().toInstant();
                long startAt = start.toEpochMilli();
                long endAt = end.toEpochMilli();
                if (startAt >= endAt) {
                    throw invalidScheduleRange();
                }
                UnplannedActivity existing = activities.selectOne(Wrappers.<UnplannedActivity>query()
                    .eq("business_date", date.toString()).eq("activity_tag_id", request.activityTagId())
                    .eq("schedule_start_at", startAt).eq("schedule_end_at", endAt));
                if (existing != null) {
                    return existing.getId();
                }
                ActivityTagRefVO tag = scheduleCardTag(date, request.activityTagId(), start, end);
                days.fix(date);
                UnplannedActivity record = new UnplannedActivity();
                record.setId(nextId(record));
                record.setBusinessDate(date.toString());
                record.setName(tag.name());
                record.setActivityTagId(Long.parseLong(tag.activityTagId()));
                record.setScheduleStartAt(startAt);
                record.setScheduleEndAt(endAt);
                record.setVersion(0L);
                record.setCreatedAt(now.toEpochMilli());
                record.setUpdatedAt(now.toEpochMilli());
                activities.insert(record);
                audit.revision(operation, ACTIVITY, record.getId(), 0, "name", null, tag.name());
                audit.revision(operation, ACTIVITY, record.getId(), 0, ACTIVITY_TAG_ID_FIELD, null,
                    tag.activityTagId());
                audit.revision(operation, ACTIVITY, record.getId(), 0, "scheduleTimeRange", null,
                    new TimeRange(offset(startAt), offset(endAt)));
                return record.getId();
            });
    }

    private ActivityTagRefVO scheduleCardTag(LocalDate date, String tagId, Instant start, Instant end) {
        Instant coveredUntil = start;
        Boolean fixed = null;
        for (EffectiveSlotVO slot : schedule.effectiveDay(date).slots()) {
            ActivityTagRefVO tag = slot.activityTag();
            Instant slotStart = slot.timeRange().startAt().toInstant();
            Instant slotEnd = slot.timeRange().endAt().toInstant();
            boolean coversNext = slotEnd.isAfter(coveredUntil) && !slotStart.isAfter(coveredUntil);
            boolean sameTag = tag != null && tag.activityTagId().equals(tagId) && !"SLEEP".equals(tag.builtinCode());
            if (!coversNext || !sameTag) {
                continue;
            }
            boolean displayable = slot.fixedOccupied() || tag.category() != ActivityTagCategory.TASK;
            boolean sameOccupation = fixed == null || fixed.equals(slot.fixedOccupied());
            if (!displayable || !sameOccupation) {
                continue;
            }
            if (!slotEnd.isBefore(end)) {
                return tag;
            }
            coveredUntil = slotEnd;
            fixed = slot.fixedOccupied();
        }
        throw invalidScheduleRange();
    }

    private static BusinessException invalidScheduleRange() {
        return BusinessException.legacyUnprocessableContent(INVALID_TIME_RANGE, "时段与有效作息卡不匹配");
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO createUnplannedActivity(LocalDate date, String key, CreateUnplannedActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(key, ExecutionWriteOperation.CREATE_UNPLANNED_ACTIVITY, date, request, 201, ACTIVITY, now,
            id -> activityView(activity(id, true), today), operation -> {
                ensureOpen(date, today);
                Long taskId = linkedTaskId(request.taskId());
                ReviewRoundKey review = reviewKey(request.review());
                validateActivityReview(taskId, review, date);
                Day day = days.fix(date);
                Long tag = enabledTag(request.activityTagId());
                String name = activityName(request.name());
                UnplannedActivity record = new UnplannedActivity();
                record.setId(nextId(record));
                record.setBusinessDate(date.toString());
                record.setName(name);
                record.setActivityTagId(tag);
                record.setTaskId(taskId);
                setActivityReview(record, review);
                record.setNote(request.note());
                record.setVersion(0L);
                record.setCreatedAt(now.toEpochMilli());
                record.setUpdatedAt(now.toEpochMilli());
                activities.insert(record);
                audit.revision(operation, ACTIVITY, record.getId(), 0, "name", null, name);
                audit.revision(operation, ACTIVITY, record.getId(), 0, ACTIVITY_TAG_ID_FIELD, null, tag.toString());
                if (taskId != null) {
                    audit.revision(operation, ACTIVITY, record.getId(), 0, "taskId", null, taskId.toString());
                }
                if (review != null) {
                    audit.revision(operation, ACTIVITY, record.getId(), 0, REVIEW_FIELD, null, reviewValue(review));
                }
                if (request.note() != null) {
                    audit.revision(operation, ACTIVITY, record.getId(), 0, "note", null, request.note());
                }
                if (request.timeRange() != null) {
                    insertSegment(
                        null,
                        record.getId(),
                        taskId,
                        date,
                        resolve(request.timeRange(), day, now),
                        null,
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
        return write(key, ExecutionWriteOperation.UPDATE_UNPLANNED_ACTIVITY, id, request, 200, ACTIVITY, now,
            resource -> activityView(activity(resource, true), today),
            operation -> changeActivity(id, request, false, operation, now));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO recordActivityResult(long id, String key, RecordActivityResultDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(key, ExecutionWriteOperation.RECORD_ACTIVITY_RESULT, id, request, 200, ACTIVITY, now,
            resource -> activityView(activity(resource, true), today), operation -> {
                UnplannedActivity record = activity(id, false);
                if (request.result() == ActivityExecutionResult.COMPLETED && reviewKey(record) != null) {
                    throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "请通过复习达标确认完成");
                }
                boolean canCompleteTask = request.result() == ActivityExecutionResult.COMPLETED
                    && record.getTaskId() != null && reviewKey(record) == null;
                if (request.taskCompletion() != null && !canCompleteTask) {
                    throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "该活动不支持同时完成任务");
                }
                finishActivity(record, request.result(), request.baseVersion(), request.stopRunningSegmentId(),
                    operation, now);
                if (request.taskCompletion() != null) {
                    taskCompletion.completeLinked(record.getTaskId(), request.taskCompletion(), operation, now);
                }
                return id;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void completeReviewCarrier(boolean planItem, long id, long version, String segmentId,
        long operation, Instant now) {
        if (planItem) {
            PlanItemExecution record = execution(id, now);
            Change change = new Change("status", record.getStatus(), COMPLETED);
            checkVersion(PLAN_EXECUTION, id, record.getVersion(), version, true, List.of(change));
            stopPlanItemTimer(id, segmentId, operation, now);
            changeExecutionStatus(record, COMPLETED, operation, now);
        } else {
            finishActivity(activity(id, false), ActivityExecutionResult.COMPLETED, version, segmentId, operation, now);
        }
    }

    @Override
    public void undoReviewCarrierCompletion(boolean planItem, long id, long originalOperation,
        long operation, Instant now) {
        String type = planItem ? PLAN_EXECUTION : ACTIVITY;
        String field = planItem ? "status" : "executionResult";
        audit.operationRevision(originalOperation, type, field)
            .filter(revision -> revision.entityId() == id
                && audit.source(type, id, field, revision.entityVersion()).isEmpty())
            .ifPresent(revision -> {
                if (planItem) {
                    PlanItemExecution record = executions.selectById(id);
                    if (record != null && record.getStatus() == COMPLETED) {
                        ExecutionStatus previous = switch (revision.oldValue()) {
                            case "\"NOT_STARTED\"" -> hasActivePlanSegments(id) ? IN_PROGRESS : NOT_STARTED;
                            case "\"INCOMPLETE\"" -> INCOMPLETE;
                            default -> IN_PROGRESS;
                        };
                        changeExecutionStatus(record, previous, operation, now);
                    }
                } else {
                    UnplannedActivity record = activity(id, false);
                    if (record.getExecutionResult() == ActivityExecutionResult.COMPLETED) {
                        ActivityExecutionResult previous = revision.oldValue() == null
                            ? null : ActivityExecutionResult.INCOMPLETE;
                        changeActivityResult(record, previous, operation, now);
                    }
                }
            });
    }

    private void finishActivity(UnplannedActivity record, ActivityExecutionResult result, long version, String boundId,
        long operation, Instant now) {
        long id = record.getId();
        requireActive(record.getVoidedAt());
        Change change = new Change("executionResult", record.getExecutionResult(), result);
        checkVersion(ACTIVITY, id, record.getVersion(), version, true, List.of(change));
        ExecutionSegment active = running();
        if (active != null && ObjectUtil.notEqual(active.getUnplannedActivityId(), id)) {
            active = null;
        }
        bindRunningTimer(active, boundId, TIMER_RUNNING);
        if (active != null) {
            stop(active, now, false, operation, now);
        }
        changeActivityResult(record, result, operation, now);
    }

    private void changeActivityResult(UnplannedActivity record, ActivityExecutionResult result, long operation,
        Instant now) {
        Change change = new Change("executionResult", record.getExecutionResult(), result);
        if (change.changed()) {
            record.setExecutionResult(result);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(record.getVersion(), activities.updateById(record));
            revise(operation, ACTIVITY, record.getId(), record.getVersion(), List.of(change));
        }
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Receipt<UnplannedActivityVO> updateUnplannedActivityDisposition(long id, String key,
        UpdateDispositionDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        UpdateUnplannedActivityDTO updates = UpdateUnplannedActivityDTO.builder()
            .baseVersion(request.baseVersion()).disposition(request.disposition()).build();
        return writeWithReceipt(key, "updateUnplannedActivityDisposition", id, request, 200, ACTIVITY, now, true,
            resource -> activityView(activity(resource, true), today, true),
            operation -> changeActivity(id, updates, true, operation, now));
    }

    private long changeActivity(long id, UpdateUnplannedActivityDTO request, boolean mcp, long operation, Instant now) {
        UnplannedActivity record = activity(id, false);
        requireActive(record.getVoidedAt());
        requireScheduleActivityFields(record, request);
        ArrayList<Change> changes = new ArrayList<>();
        String name = record.getName();
        Long tag = record.getActivityTagId();
        Long taskId = record.getTaskId();
        if (request.taskId().isPresent()) {
            taskId = linkedTaskId(request.taskId().orElse(null));
            changes.add(new Change("taskId", text(record.getTaskId()), text(taskId)));
        }
        boolean dispositionSubmitted = request.disposition().isPresent();
        Disposition active = dispositionSubmitted || request.taskId().isPresent()
            ? activeDisposition(ACTIVITY_ID_COLUMN, id) : null;
        boolean requiresLinkedTask = dispositionSubmitted || active != null;
        if (taskId == null && requiresLinkedTask) {
            if (mcp) {
                throw BusinessException.legacyUnprocessableContent(NOT_LINKED_TO_TASK, "关联任务后才能记录处置意愿");
            }
            throw new BusinessException(CONFLICT, DISPOSITION_REQUIRES_TASK, "关联任务后才能记录处置意愿");
        }
        Change dispositionChange = null;
        if (dispositionSubmitted) {
            dispositionChange = dispositionChange(active, request.disposition().orElse(null));
            changes.add(dispositionChange);
        }
        ReviewRoundKey previousReview = reviewKey(record);
        ReviewRoundKey review = previousReview;
        if (request.review().isPresent()) {
            review = reviewKey(request.review().orElse(null));
            changes.add(new Change(REVIEW_FIELD, reviewValue(previousReview), reviewValue(review)));
        }
        List<Change> feedbackChanges = executionChanges(record.getEstimatedProgress(),
            record.getExecutionPosition(), record.getIssue(),
            request.estimatedProgress(), request.executionPosition(), request.issue());
        changes.addAll(feedbackChanges);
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
            changes.add(new Change(NOTE_FIELD, record.getNote(), note));
        }
        if (changes.isEmpty()) {
            throw invalid("name", "至少提交一个可修改字段");
        }
        checkExecutionPatchVersion(ACTIVITY, id, record.getVersion(), request.baseVersion(), changes);
        if (!Objects.equals(previousReview, review) || !Objects.equals(record.getTaskId(), taskId)) {
            requireNoReviewPass(record);
            validateActivityReview(taskId, review, LocalDate.parse(record.getBusinessDate()));
            requireRunningActivityTaskCanStart(id, taskId, review);
        }
        if (changes.stream().anyMatch(Change::changed)) {
            if (dispositionChange != null && dispositionChange.changed()) {
                saveDisposition(active, (DispositionVO)dispositionChange.after(), null, id,
                    LocalDate.parse(record.getBusinessDate()), now);
            }
            record.setName(name);
            record.setActivityTagId(tag);
            record.setTaskId(taskId);
            setActivityReview(record, review);
            record.setEstimatedProgress(request.estimatedProgress().orElse(record.getEstimatedProgress()));
            record.setExecutionPosition(request.executionPosition().orElse(record.getExecutionPosition()));
            record.setIssue(request.issue().orElse(record.getIssue()));
            record.setNote(note);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(record.getVersion(), activities.updateById(record));
            revise(operation, ACTIVITY, id, record.getVersion(), changes);
        }
        return id;
    }

    private static void requireScheduleActivityFields(UnplannedActivity record, UpdateUnplannedActivityDTO request) {
        if (!scheduleBacked(record)) {
            return;
        }
        boolean identity = request.name() != null || request.activityTagId() != null || request.taskId().isPresent();
        boolean review = request.review().isPresent() || request.disposition().isPresent();
        boolean feedback = request.estimatedProgress().isPresent() || request.executionPosition().isPresent()
            || request.issue().isPresent();
        if (identity || review || feedback) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "作息卡只支持修改备注");
        }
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
                    requireNoReviewPass(record);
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
                Change change = new Change(NOTE_VOIDED_FIELD, record.getNoteVoidedAt() != null, voided);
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
    public void updatePlanItemExecution(long id, String key, UpdatePlanItemExecutionDTO request, Instant now) {
        write(key, ExecutionWriteOperation.UPDATE_PLAN_ITEM_EXECUTION, id, request, 200, PLAN_EXECUTION, now,
            resource -> resource,
            operation -> changePlanItemExecution(id, request, operation, now));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public long updatePlanItemDisposition(long id, String key, UpdateDispositionDTO request, Instant now) {
        UpdatePlanItemExecutionDTO updates = UpdatePlanItemExecutionDTO.builder()
            .baseVersion(request.baseVersion()).disposition(request.disposition()).build();
        return writeWithReceipt(key, "updatePlanItemDisposition", id, request, 200, PLAN_EXECUTION, now, true,
            resource -> resource, operation -> changePlanItemExecution(id, updates, operation, now)).operationId();
    }

    private long changePlanItemExecution(long id, UpdatePlanItemExecutionDTO request, long operation, Instant now) {
        CurrentItem item = currentItem(id);
        boolean executionFeedback = request.estimatedProgress().isPresent()
            || request.executionPosition().isPresent() || request.issue().isPresent()
            || request.disposition().isPresent();
        if (executionFeedback && item.kind() == PlanItemKind.LIFE) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "该计划项不支持此执行字段");
        }
        if (executionFeedback) {
            ensureOpen(item.date(), days.currentDate(now));
        }
        if (!request.note().isPresent() && !executionFeedback) {
            throw invalid("note", "至少提交一个可修改字段");
        }
        PlanItemExecution record = execution(id, now);
        List<Change> changes = executionChanges(record.getEstimatedProgress(),
            record.getExecutionPosition(), record.getIssue(),
            request.estimatedProgress(), request.executionPosition(), request.issue());
        Disposition active = request.disposition().isPresent() ? activeDisposition(PLAN_ITEM_ID_COLUMN, id) : null;
        Change dispositionChange = null;
        if (request.disposition().isPresent()) {
            dispositionChange = dispositionChange(active, request.disposition().orElse(null));
            changes.add(dispositionChange);
        }
        if (request.note().isPresent()) {
            requireActive(record.getNoteVoidedAt());
            changes.add(new Change(NOTE_FIELD, record.getNote(), request.note().orElse(null)));
        }
        checkExecutionPatchVersion(PLAN_EXECUTION, id, record.getVersion(), request.baseVersion(), changes);
        if (changes.stream().anyMatch(Change::changed)) {
            if (dispositionChange != null && dispositionChange.changed()) {
                saveDisposition(active, (DispositionVO)dispositionChange.after(), id, null, item.date(), now);
            }
            record.setNote(request.note().orElse(record.getNote()));
            record.setEstimatedProgress(request.estimatedProgress().orElse(record.getEstimatedProgress()));
            record.setExecutionPosition(request.executionPosition().orElse(record.getExecutionPosition()));
            record.setIssue(request.issue().orElse(record.getIssue()));
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(record.getVersion(), executions.updateById(record));
            revise(operation, PLAN_EXECUTION, id, record.getVersion(), changes);
        }
        return id;
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemStatus(long id, String key, UpdateExecutionStatusDTO request) {
        Instant now = now();
        write(key, ExecutionWriteOperation.UPDATE_PLAN_ITEM_EXECUTION_STATUS, id, request, 200, PLAN_EXECUTION, now,
            resource -> resource,
            operation -> {
                CurrentItem item = currentItem(id);
                PlanItemExecution record = execution(id, now);
                Change change = new Change("status", record.getStatus(), request.status());
                checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.baseVersion(), false, List.of(change));
                if (request.status() == NOT_STARTED && hasActivePlanSegments(id)) {
                    throw new BusinessException(CONFLICT, EXECUTION_STATUS_INCONSISTENT, "已有有效的执行时段");
                }
                if (request.status() == IN_PROGRESS && change.changed()) {
                    requireTaskCanStart(item.taskId(), item.kind() == PlanItemKind.TASK);
                }
                stopPlanItemTimer(id, request.stopRunningSegmentId(), operation, now);
                changeExecutionStatus(record, request.status(), operation, now);
                return id;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public long completeLinkedTaskItem(long id, CompletePlanItemWithTaskDTO request, long operation, Instant now) {
        CurrentItem item = currentItem(id);
        if (item.kind() != PlanItemKind.TASK || item.taskId() == null) {
            throw BusinessException.legacyUnprocessableContent(NOT_LINKED_TO_TASK, "该计划项不支持确认关联任务完成");
        }
        PlanItemExecution record = execution(id, now);
        Change change = new Change("status", record.getStatus(), COMPLETED);
        checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.baseVersion(), true, List.of(change));
        stopPlanItemTimer(id, request.stopRunningSegmentId(), operation, now);
        changeExecutionStatus(record, COMPLETED, operation, now);
        return item.taskId();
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
            Change change = new Change(NOTE_VOIDED_FIELD, record.getNoteVoidedAt() != null, voided);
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
    public QuickFeedbackVO createQuickFeedback(long id, String key, CreateQuickFeedbackDTO request) {
        Instant now = now();
        return write(key, ExecutionWriteOperation.CREATE_QUICK_FEEDBACK, id, request, 201, FEEDBACK, now,
            this::readFeedback, operation -> {
                CurrentItem item = currentItem(id);
                ensureOpen(item.date(), days.currentDate(now));
                if (item.kind() == PlanItemKind.LIFE) {
                    throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "快捷反馈适用于任务和复习计划项");
                }
                QuickFeedbackKind kind = request.kind();
                validateFeedbackFields(kind, request.reasonableMinutes() != null, request.reconsiderDate() != null);
                replaceFeedback(id, request, operation, now);
                requireAvailableFeedback(id, kind);
                QuickFeedback record = new QuickFeedback();
                record.setId(nextId(record));
                record.setPlanItemId(id);
                record.setKind(kind);
                record.setReasonableMinutes(request.reasonableMinutes());
                record.setReconsiderDate(request.reconsiderDate());
                record.setVersion(0L);
                record.setCreatedAt(now.toEpochMilli());
                record.setUpdatedAt(now.toEpochMilli());
                feedback.insert(record);
                return record.getId();
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO updateQuickFeedback(long id, String key, UpdateQuickFeedbackDTO request) {
        Instant now = now();
        return write(key, ExecutionWriteOperation.UPDATE_QUICK_FEEDBACK, id, request, 200, FEEDBACK, now,
            this::readFeedback, operation -> {
                QuickFeedback record = requireFeedback(id, false);
                requireActive(record.getVoidedAt());
                boolean minutes = request.reasonableMinutes().isPresent();
                boolean date = request.reconsiderDate().isPresent();
                if (!minutes && !date) {
                    throw invalid("reasonableMinutes", "至少提交一个可修改字段");
                }
                validateFeedbackFields(record.getKind(), minutes, date);
                Integer reasonableMinutes = request.reasonableMinutes().orElse(record.getReasonableMinutes());
                LocalDate reconsiderDate = request.reconsiderDate().orElse(record.getReconsiderDate());
                List<Change> changes =
                    List.of(new Change("reasonableMinutes", record.getReasonableMinutes(), reasonableMinutes),
                        new Change("reconsiderDate", record.getReconsiderDate(), reconsiderDate));
                checkVersion(FEEDBACK, id, record.getVersion(), request.baseVersion(), true, changes);
                if (changes.stream().anyMatch(Change::changed)) {
                    record.setReasonableMinutes(reasonableMinutes);
                    record.setReconsiderDate(reconsiderDate);
                    persistFeedback(record, operation, now, changes);
                }
                return id;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO setQuickFeedbackVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        ExecutionWriteOperation<Long, VersionedActionDTO> writeOperation =
            voided ? ExecutionWriteOperation.VOID_QUICK_FEEDBACK : ExecutionWriteOperation.RESTORE_QUICK_FEEDBACK;
        return write(key, writeOperation, id, request, 200, FEEDBACK, now, this::readFeedback, operation -> {
            QuickFeedback record = requireFeedback(id, false);
            requireVoidState(record.getVoidedAt(), voided);
            checkVersion(FEEDBACK, id, record.getVersion(), request.baseVersion(), true, List.of());
            if (!voided) {
                requireAvailableFeedback(record.getPlanItemId(), record.getKind());
            }
            setFeedbackVoidState(record, operation, now, voided);
            return id;
        });
    }

    private void replaceFeedback(long id, CreateQuickFeedbackDTO request, long operation, Instant now) {
        if (request.replaces() == null) {
            return;
        }
        long replaceId;
        try {
            replaceId = Long.parseLong(request.replaces().quickFeedbackId());
        } catch (NumberFormatException invalid) {
            throw BusinessException.legacyUnprocessableContent(REFERENCE_INVALID, "快捷反馈标识无效");
        }
        QuickFeedback previous = feedback.selectById(replaceId);
        if (previous == null || previous.getPlanItemId() != id || opposite(request.kind()) != previous.getKind()) {
            throw BusinessException.legacyUnprocessableContent(REFERENCE_INVALID, "要替换的快捷反馈与本次操作不匹配");
        }
        requireActive(previous.getVoidedAt());
        checkVersion(FEEDBACK, replaceId, previous.getVersion(), request.replaces().baseVersion(), true, List.of());
        setFeedbackVoidState(previous, operation, now, true);
    }

    private void requireAvailableFeedback(long id, QuickFeedbackKind kind) {
        List<QuickFeedback> active = activeFeedback(id).list();
        for (QuickFeedback record : active) {
            if (record.getKind() == kind) {
                throw new BusinessException(CONFLICT, QUICK_FEEDBACK_EXISTS, "该快捷反馈已存在",
                    problem -> problem.setConflictingQuickFeedback(QuickFeedbackConverter.toView(record)));
            }
            if (record.getKind() == opposite(kind)) {
                throw new BusinessException(CONFLICT, QUICK_FEEDBACK_EXCLUSIVE, "请确认替换互斥的快捷反馈",
                    problem -> problem.setConflictingQuickFeedback(QuickFeedbackConverter.toView(record)));
            }
        }
    }

    private LambdaQueryChainWrapper<QuickFeedback> activeFeedback(long id) {
        return new LambdaQueryChainWrapper<>(feedback).eq(QuickFeedback::getPlanItemId, id)
            .isNull(QuickFeedback::getVoidedAt);
    }

    private static QuickFeedbackKind opposite(QuickFeedbackKind kind) {
        return switch (kind) {
            case TIME_SHORT -> QuickFeedbackKind.TIME_LONG;
            case TIME_LONG -> QuickFeedbackKind.TIME_SHORT;
            case NOT_NOW -> null;
        };
    }

    private static void validateFeedbackFields(QuickFeedbackKind kind, boolean minutes, boolean date) {
        boolean invalidMinutes = minutes && kind != QuickFeedbackKind.TIME_LONG;
        boolean invalidDate = date && kind != QuickFeedbackKind.NOT_NOW;
        if (invalidMinutes || invalidDate) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "附加信息不适用于此快捷反馈");
        }
    }

    private void setFeedbackVoidState(QuickFeedback record, long operation, Instant now, boolean voided) {
        record.setVoidedAt(voided ? now.toEpochMilli() : null);
        persistFeedback(record, operation, now, List.of(new Change("voided", !voided, voided)));
    }

    private void persistFeedback(QuickFeedback record, long operation, Instant now, List<Change> changes) {
        record.setUpdatedAt(now.toEpochMilli());
        requireUpdated(record.getVersion(), feedback.updateById(record));
        revise(operation, FEEDBACK, record.getId(), record.getVersion(), changes);
    }

    private QuickFeedback requireFeedback(long id, boolean replay) {
        QuickFeedback record = feedback.selectById(id);
        if (record == null) {
            throw missing(replay || audit.deleted(FEEDBACK, id), "找不到快捷反馈");
        }
        return record;
    }

    private static List<Change> executionChanges(Integer currentProgress, String currentPosition, String currentIssue,
        JsonNullable<Integer> progress, JsonNullable<String> position, JsonNullable<String> issue) {
        List<Change> changes = new ArrayList<>();
        if (progress.isPresent()) {
            changes.add(new Change("estimatedProgress", currentProgress, progress.orElse(null)));
        }
        if (position.isPresent()) {
            changes.add(new Change("executionPosition", currentPosition, position.orElse(null)));
        }
        if (issue.isPresent()) {
            changes.add(new Change("issue", currentIssue, issue.orElse(null)));
        }
        return changes;
    }

    private static ReviewRoundKey reviewKey(ReviewRefDTO input) {
        if (input == null) {
            return null;
        }
        try {
            return new ReviewRoundKey(Long.parseLong(input.reviewSequenceId()), input.round());
        } catch (NumberFormatException invalidId) {
            throw BusinessException.legacyUnprocessableContent(REFERENCE_INVALID, "复习序列标识无效");
        }
    }

    private static ReviewRoundKey reviewKey(UnplannedActivity record) {
        return record.getReviewSequenceId() == null ? null
            : new ReviewRoundKey(record.getReviewSequenceId(), record.getReviewRound());
    }

    private static String reviewValue(ReviewRoundKey key) {
        return key == null ? null : key.sequenceId() + ":" + key.round();
    }

    private void validateActivityReview(Long taskId, ReviewRoundKey key, LocalDate date) {
        if (key == null) {
            return;
        }
        if (taskId == null) {
            throw BusinessException.legacyUnprocessableContent(NOT_LINKED_TO_TASK, "标记为复习前需要关联任务");
        }
        requireLiveTask(taskId);
        reviewRounds.validateActivityRound(taskId, key, date);
    }

    private static void setActivityReview(UnplannedActivity record, ReviewRoundKey review) {
        record.setIsReview(review != null);
        record.setReviewSequenceId(review == null ? null : review.sequenceId());
        record.setReviewRound(review == null ? null : review.round());
    }

    private Long linkedTaskId(String value) {
        if (value == null) {
            return null;
        }
        try {
            long id = Long.parseLong(value);
            if (taskQueries.referencesExist(Set.of(id))) {
                return id;
            }
        } catch (NumberFormatException invalidId) {
            throw BusinessException.legacyUnprocessableContent(REFERENCE_INVALID, "关联任务标识无效");
        }
        throw BusinessException.legacyUnprocessableContent(REFERENCE_INVALID, "找不到要关联的任务");
    }

    private static String text(Long id) {
        return id == null ? null : id.toString();
    }

    private QuickFeedbackVO readFeedback(long id) {
        return QuickFeedbackConverter.toView(requireFeedback(id, true));
    }

    private Map<Long, List<QuickFeedbackVO>> feedbackByItems(Set<Long> ids) {
        return feedback.selectList(Wrappers.<QuickFeedback>query().in("plan_item_id", ids).orderByAsc("id"))
            .stream().collect(Collectors.groupingBy(QuickFeedback::getPlanItemId,
                Collectors.mapping(QuickFeedbackConverter::toView, Collectors.toList())));
    }

    @Override
    public ExecutionSegmentVO readStartPlanItemTimerResult(long id, String key, StartPlanItemTimerDTO request) {
        return segmentResult(key, START_PLAN_ITEM_TIMER_OPERATION, id, request);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO startPlanItemTimer(long id, String key, StartPlanItemTimerDTO request) {
        Instant now = now();
        return writeSegment(key, START_PLAN_ITEM_TIMER_OPERATION, id, request, 201, now, operation -> {
            CurrentItem item = currentItem(id);
            PlanItemExecution record = execution(id, now);
            List<Change> changes = record.getStatus() == IN_PROGRESS ? List.<Change>of()
                : List.of(new Change("status", record.getStatus(), IN_PROGRESS));
            checkVersion(PLAN_EXECUTION, id, record.getVersion(), request.baseVersion(), false, changes);
            boolean hasEnded = record.getStatus() == COMPLETED || record.getStatus() == INCOMPLETE;
            if (hasEnded && !Boolean.TRUE.equals(request.resumeExecution())) {
                throw new BusinessException(CONFLICT, EXECUTION_NOT_RESUMED, "请先确认恢复执行");
            }
            requireTaskCanStart(item.taskId(), item.kind() == PlanItemKind.TASK);
            stopForSwitch(request.stopRunningSegmentId(), operation, now);
            LocalDate actualDate = days.currentDate(now);
            days.fix(actualDate);
            long segmentId = insertSegment(id, null, item.taskId(), actualDate, new SegmentRange(now, null),
                item.endAt(), operation, now);
            changeExecutionStatus(record, IN_PROGRESS, operation, now);
            return segmentId;
        });
    }

    @Override
    public ExecutionSegmentVO readStartActivityTimerResult(long id, String key,
        StartUnplannedActivityTimerDTO request) {
        return segmentResult(key, START_ACTIVITY_TIMER_OPERATION, id, request);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO startActivityTimer(long id, String key, StartUnplannedActivityTimerDTO request) {
        Instant now = now();
        return writeSegment(key, START_ACTIVITY_TIMER_OPERATION, id, request, 201, now, operation -> {
            UnplannedActivity record = activity(id, false);
            requireActive(record.getVoidedAt());
            LocalDate date = LocalDate.parse(record.getBusinessDate());
            LocalDate actualDate = days.currentDate(now);
            if (!scheduleBacked(record)) {
                requireCurrentDate(date, now);
            }
            if (record.getExecutionResult() != null) {
                throw new BusinessException(CONFLICT, EXECUTION_NOT_RESUMED, "该活动已记录本次结果");
            }
            checkVersion(ACTIVITY, id, record.getVersion(), request.baseVersion(), false, List.of());
            requireTaskCanStart(record.getTaskId(), reviewKey(record) == null);
            stopForSwitch(request.stopRunningSegmentId(), operation, now);
            days.fix(actualDate);
            return insertSegment(null, id, record.getTaskId(), actualDate, new SegmentRange(now, null),
                record.getScheduleEndAt(), operation, now);
        });
    }

    private void requireRunningActivityTaskCanStart(long activityId, Long taskId, ReviewRoundKey review) {
        if (taskId != null && review == null && segments.exists(Wrappers.<ExecutionSegment>query()
            .eq(ACTIVITY_ID_COLUMN, activityId).isNull("ended_at").isNull("voided_at"))) {
            requireTaskCanStart(taskId, true);
        }
    }

    private void requireLiveTask(long taskId) {
        if (!taskQueries.referencesExist(Set.of(taskId))) {
            throw deletedTaskReference();
        }
    }

    private static BusinessException deletedTaskReference() {
        return new BusinessException(UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务已删除");
    }

    private void requireTaskCanStart(Long taskId, boolean ordinary) {
        if (taskId == null) {
            return;
        }
        if (!ordinary) {
            requireLiveTask(taskId);
            return;
        }
        PlanTaskFacts facts = taskQueries.planFacts(Set.of(taskId)).get(taskId);
        if (facts == null) {
            throw deletedTaskReference();
        }
        List<PredecessorVO> unmet = facts.unmetPredecessors();
        if (!unmet.isEmpty()) {
            throw new BusinessException(CONFLICT, EXECUTION_DEPENDENCY_UNMET, "前置任务尚未完成，暂不能开始执行",
                problem -> problem.setExecutionDependencies(unmet));
        }
    }

    @Override
    public ExecutionSegmentVO readStopTimerResult(long id, String key, StopTimerDTO request) {
        return segmentResult(key, STOP_TIMER_OPERATION, id, request);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO stopTimer(long id, String key, StopTimerDTO request) {
        Instant now = now();
        return writeSegment(key, STOP_TIMER_OPERATION, id, request, 200, now, operation -> {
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
            stop(record, end, Boolean.TRUE.equals(request.pause()), operation, now);
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO createPlanItemSegment(long id, String key, CreatePlanItemSegmentDTO request) {
        Instant now = now();
        return writeSegment(key, ExecutionWriteOperation.CREATE_PLAN_ITEM_EXECUTION_SEGMENT, id, request, 201, now,
            operation -> {
                CurrentItem item = currentItem(id);
                SegmentRange range = resolve(request.timeRange(), days.day(item.date()), now);
                PlanItemExecution execution = execution(id, now);
                List<Change> changes = execution.getStatus() == NOT_STARTED
                    ? List.of(new Change("status", NOT_STARTED, IN_PROGRESS)) : List.<Change>of();
                checkVersion(PLAN_EXECUTION, id, execution.getVersion(), request.baseVersion(), false, changes);
                long segmentId = insertSegment(id, null, item.taskId(), item.date(), range, null, operation, now);
                startExecutionIfNeeded(execution, operation, now);
                return segmentId;
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO createActivitySegment(long id, String key, CreateUnplannedActivitySegmentDTO request) {
        Instant now = now();
        return writeSegment(key, ExecutionWriteOperation.CREATE_UNPLANNED_ACTIVITY_EXECUTION_SEGMENT, id, request, 201,
            now, operation -> {
                UnplannedActivity record = activity(id, false);
                requireActive(record.getVoidedAt());
                LocalDate date = LocalDate.parse(record.getBusinessDate());
                return insertSegment(null, id, record.getTaskId(), date,
                    resolve(request.timeRange(), days.day(date), now),
                    null, operation, now);
            });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO updateSegment(long id, String key, UpdateExecutionSegmentDTO request) {
        Instant now = now();
        return writeSegment(key, ExecutionWriteOperation.UPDATE_EXECUTION_SEGMENT, id, request, 200, now, operation -> {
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
            requireNoOverlap(segments.overlaps(range.start().toEpochMilli(), range.end().toEpochMilli(), id));
            if (change.changed()) {
                long updatedStart = range.start().toEpochMilli();
                boolean startChanged = updatedStart != record.getStartedAt();
                record.setStartedAt(updatedStart);
                record.setEndedAt(range.end().toEpochMilli());
                record.setUpdatedAt(now.toEpochMilli());
                requireUpdated(record.getVersion(), segments.updateById(record));
                if (startChanged) {
                    Long taskId = record.getPlanItemId() == null
                        ? activity(record.getUnplannedActivityId(), false).getTaskId()
                        : items.historicalTaskId(record.getPlanItemId());
                    attributions.materialize(id, taskId, day.date(), updatedStart);
                }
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
                requireNoOverlap(segments.overlaps(record.getStartedAt(), record.getEndedAt(), id));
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
    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteSegment(long id, String key, long baseVersion) {
        permanentDelete(id, key, baseVersion, "deleteExecutionSegment", SEGMENT, (operation, now) -> {
            ExecutionSegment segment = segments.selectById(id);
            if (segment == null) {
                throw missing(false, "找不到执行时段");
            }
            requireDeletionVersion(SEGMENT, id, segment.getVersion(), baseVersion, () -> {
                OffsetDateTime start = offset(segment.getStartedAt());
                OffsetDateTime end = offset(segment.getEndedAt());
                return List.of(
                    new Change("endedAt", end, null),
                    new Change("timeRange", end == null ? null : new TimeRange(start, end), null),
                    new Change("voided", segment.getVoidedAt() != null, null));
            });
            if (segment.getEndedAt() == null) {
                throw timerConflict(TIMER_RUNNING, segment);
            }
            LocalDate ownerDate = segment.getPlanItemId() == null
                ? LocalDate.parse(activities.selectById(segment.getUnplannedActivityId()).getBusinessDate())
                : planItemDate(segment.getPlanItemId());
            deleteSegmentFacts(segment, ownerDate, operation, now);
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteQuickFeedback(long id, String key, long baseVersion) {
        permanentDelete(id, key, baseVersion, "deleteQuickFeedback", FEEDBACK, (operation, now) -> {
            QuickFeedback record = feedback.selectById(id);
            if (record == null) {
                throw missing(false, "找不到快捷反馈");
            }
            requireDeletionVersion(FEEDBACK, id, record.getVersion(), baseVersion, () -> List.of(
                new Change("reasonableMinutes", record.getReasonableMinutes(), null),
                new Change("reconsiderDate", record.getReconsiderDate(), null),
                new Change("voided", record.getVoidedAt() != null, null)));
            feedback.deleteById(id);
            audit.recordDeletion(operation, FEEDBACK, id, null, now);
            audit.recordExecutionDeletionDay(operation, planItemDate(record.getPlanItemId()));
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deletePlanItemNote(long id, String key, long baseVersion) {
        permanentDelete(id, key, baseVersion, "deletePlanItemNote", PLAN_EXECUTION, (operation, now) -> {
            PlanItemExecution record = executions.selectById(id);
            requireNote(record == null ? null : record.getNote());
            requireDeletionVersion(PLAN_EXECUTION, id, record.getVersion(), baseVersion, () -> List.of(
                new Change(NOTE_FIELD, record.getNote(), null),
                new Change(NOTE_VOIDED_FIELD, record.getNoteVoidedAt() != null, null),
                new Change("status", record.getStatus(), null),
                new Change("estimatedProgress", record.getEstimatedProgress(), null),
                new Change("executionPosition", record.getExecutionPosition(), null),
                new Change("issue", record.getIssue(), null),
                new Change(DISPOSITION_FIELD, dispositionViewIfPresent(PLAN_ITEM_ID_COLUMN, id), null)));
            record.setNote(null);
            record.setNoteVoidedAt(null);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(record.getVersion(), executions.updateById(record));
            audit.recordFieldDeletion(operation, PLAN_EXECUTION, id, NOTE_FIELD, now, NOTE_VOIDED_FIELD);
            audit.recordExecutionDeletionDay(operation, planItemDate(id));
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteActivityNote(long id, String key, long baseVersion) {
        permanentDelete(id, key, baseVersion, "deleteUnplannedActivityNote", ACTIVITY, (operation, now) -> {
            UnplannedActivity record = activities.selectById(id);
            requireNote(record == null ? null : record.getNote());
            requireDeletionVersion(ACTIVITY, id, record.getVersion(), baseVersion, () -> List.of(
                new Change(NOTE_FIELD, record.getNote(), null),
                new Change(NOTE_VOIDED_FIELD, record.getNoteVoidedAt() != null, null),
                new Change("name", record.getName(), null),
                new Change(ACTIVITY_TAG_ID_FIELD, text(record.getActivityTagId()), null),
                new Change("taskId", text(record.getTaskId()), null),
                new Change(REVIEW_FIELD, reviewValue(reviewKey(record)), null),
                new Change("estimatedProgress", record.getEstimatedProgress(), null),
                new Change("executionPosition", record.getExecutionPosition(), null),
                new Change("issue", record.getIssue(), null),
                new Change("voided", record.getVoidedAt() != null, null),
                new Change(DISPOSITION_FIELD, dispositionViewIfPresent(ACTIVITY_ID_COLUMN, id), null)));
            record.setNote(null);
            record.setNoteVoidedAt(null);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(record.getVersion(), activities.updateById(record));
            audit.recordFieldDeletion(operation, ACTIVITY, id, NOTE_FIELD, now, NOTE_VOIDED_FIELD);
            audit.recordExecutionDeletionDay(operation, LocalDate.parse(record.getBusinessDate()));
        });
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void deleteSegmentFacts(ExecutionSegment segment, LocalDate ownerDate, long operation, Instant now) {
        long id = segment.getId();
        attributions.removeForSegment(id);
        segments.deleteById(id);
        audit.recordDeletion(operation, SEGMENT, id, null, now);
        LocalDate actualDate = LocalDate.parse(segment.getBusinessDate());
        audit.recordExecutionDeletionDay(operation, actualDate);
        if (!actualDate.equals(ownerDate)) {
            audit.recordExecutionDeletionDay(operation, ownerDate);
        }
    }

    private LocalDate planItemDate(long planItemId) {
        return items.businessDates(Set.of(planItemId)).get(planItemId);
    }

    private void permanentDelete(long id, String key, long baseVersion, String operationId, String type,
        BiConsumer<Long, Instant> delete) {
        WriteReceipt receipt = new WriteReceipt(audit, key, operationId, false, baseVersion, id);
        receipt.write(saved -> (Void)null, () -> {
            Instant now = now();
            long operation = receipt.operation(now);
            delete.accept(operation, now);
            return receipt.save(200, type, id, operation, now, null);
        });
    }

    private void requireDeletionVersion(String type, long id, long version, long baseVersion,
        Supplier<List<Change>> currentFields) {
        checkVersion(type, id, version, baseVersion, VersionConflict.OperationEnum.DELETE, true, currentFields);
    }

    private <T, S, R> T write(String key, ExecutionWriteOperation<S, R> operation, S scope, R request, int status,
        String resourceType, Instant now, LongFunction<T> readBack, LongFunction<Long> mutation) {
        return write(key, operation.operationId(), scope, request, status, resourceType, now, readBack, mutation);
    }

    private <T> T write(String key, String operationId, Object scope, Object request, int status, String resourceType,
        Instant now, LongFunction<T> readBack, LongFunction<Long> mutation) {
        return writeWithReceipt(key, operationId, scope, request, status, resourceType, now, false, readBack, mutation)
            .body();
    }

    private <T> Receipt<T> writeWithReceipt(String key, String operationId, Object scope, Object request, int status,
        String resourceType, Instant now, boolean mcp, LongFunction<T> readBack, LongFunction<Long> mutation) {
        WriteReceipt receipt = new WriteReceipt(audit, key, operationId, mcp, request, scope);
        return receipt.write(saved -> new Receipt<>(saved.operationId(), readBack.apply(saved.resourceId())), () -> {
            long operation = receipt.operation(now);
            long id = mutation.apply(operation);
            return receipt.saveAndRead(status, resourceType, id, operation, now,
                () -> new Receipt<>(operation, readBack.apply(id)));
        }).body();
    }

    private ExecutionSegmentVO segmentResult(String key, String operation, long id, Object request) {
        AuditService.Replay<ExecutionSegmentVO> saved = audit.replay(key, operation, false, request, id,
            record -> segmentView(segment(record.resourceId(), true)));
        return saved == null ? null : saved.body();
    }

    private <R> ExecutionSegmentVO writeSegment(String key, ExecutionWriteOperation<Long, R> operation, long scope,
        R request, int status, Instant now, LongFunction<Long> mutation) {
        return writeSegment(key, operation.operationId(), scope, request, status, now, mutation);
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

    private boolean hasActivePlanSegments(long planItemId) {
        return segments.exists(Wrappers.<ExecutionSegment>query().eq(PLAN_ITEM_ID_COLUMN, planItemId)
            .isNull("voided_at"));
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
            throw missing(replay || audit.deleted(SEGMENT, id), "找不到执行时段");
        }
        return segment;
    }

    @Override
    public ReviewCarrierFacts reviewCarrier(long activityId) {
        UnplannedActivity record = activity(activityId, false);
        return new ReviewCarrierFacts(LocalDate.parse(record.getBusinessDate()), record.getTaskId(),
            record.getReviewSequenceId(), record.getReviewRound(), record.getVoidedAt() != null);
    }

    private UnplannedActivity activity(long id, boolean replay) {
        UnplannedActivity activity = activities.selectById(id);
        if (activity == null) {
            throw missing(replay || audit.deleted(ACTIVITY, id), "找不到计划外活动");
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

    private long insertSegment(Long planId, Long activityId, Long taskId, LocalDate date, SegmentRange range,
        Long deadlineAt, long operation, Instant now) {
        long start = range.start().toEpochMilli();
        Long end = range.end() == null ? null : range.end().toEpochMilli();
        requireNoOverlap(segments.overlaps(start, end, null));
        ExecutionSegment segment = new ExecutionSegment();
        segment.setId(nextId(segment));
        segment.setPlanItemId(planId);
        segment.setUnplannedActivityId(activityId);
        segment.setBusinessDate(date.toString());
        segment.setStartedAt(start);
        segment.setEndedAt(end);
        segment.setTimerDeadlineAt(deadlineAt != null && now.toEpochMilli() <= deadlineAt ? deadlineAt : null);
        if (end == null) {
            segment.setTimerPaused(false);
        }
        segment.setVersion(0L);
        segment.setCreatedAt(now.toEpochMilli());
        segment.setUpdatedAt(now.toEpochMilli());
        segments.insert(segment);
        attributions.materialize(segment.getId(), taskId, date, start);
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
            stop(active, now, true, operation, now);
        }
    }

    private void stopPlanItemTimer(long id, String boundId, long operation, Instant now) {
        ExecutionSegment active = running();
        if (active != null && ObjectUtil.notEqual(active.getPlanItemId(), id)) {
            active = null;
        }
        bindRunningTimer(active, boundId, TIMER_RUNNING);
        if (active != null) {
            stop(active, now, false, operation, now);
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

    private void stop(ExecutionSegment segment, Instant end, boolean pause, long operation, Instant now) {
        checkEnd(Instant.ofEpochMilli(segment.getStartedAt()), end, now);
        long id = segment.getId();
        long endAt = end.toEpochMilli();
        requireNoOverlap(segments.overlaps(segment.getStartedAt(), endAt, id));
        segment.setEndedAt(endAt);
        segment.setTimerPaused(pause);
        segment.setTimerStoppedAt(now.toEpochMilli());
        segment.setUpdatedAt(now.toEpochMilli());
        requireUpdated(segment.getVersion(), segments.updateById(segment));
        audit.revision(operation, SEGMENT, id, segment.getVersion(), "endedAt", null, offset(endAt));
        if (pause) {
            audit.revision(operation, SEGMENT, id, segment.getVersion(), "timerPaused", false, true);
        }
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

    private List<ExecutionSegment> restoreConflicts(List<ExecutionSegment> selected) {
        if (selected.isEmpty()) {
            return List.of();
        }
        // 已作废的候选时段不会出现在有效时段查询中。先取整体时间窗口，再排除中间的空档。
        long start = selected.stream().mapToLong(ExecutionSegment::getStartedAt).min().orElseThrow();
        Long end = selected.stream().anyMatch(segment -> segment.getEndedAt() == null) ? null
            : selected.stream().mapToLong(ExecutionSegment::getEndedAt).max().orElseThrow();
        return segments.overlaps(start, end, null).stream()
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
        return segmentViews(records).stream().map(view -> new SegmentConflict(
            view.segmentId(),
            view.state(),
            view.ownerType(),
            view.ownerId(),
            view.ownerName(),
            view.businessDate(),
            view.startedAt(),
            view.endedAt()))
            .distinct()
            .sorted(Comparator
                .comparing((SegmentConflict conflict) -> conflict.state() != SegmentState.RUNNING)
                .thenComparing(SegmentConflict::startedAt).thenComparing(SegmentConflict::segmentId))
            .toList();
    }

    private List<ExecutionSegmentVO> segmentViews(Collection<ExecutionSegment> records) {
        Set<Long> planIds = records.stream().map(ExecutionSegment::getPlanItemId)
            .filter(Objects::nonNull).collect(Collectors.toSet());
        Set<Long> activityIds = records.stream().map(ExecutionSegment::getUnplannedActivityId)
            .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> titles = items.titles(planIds);
        Map<Long, LocalDate> ownerDates = items.businessDates(planIds);
        Map<Long, UnplannedActivity> owners = activityIds.isEmpty() ? Map.of()
            : activities.selectByIds(activityIds).stream().collect(
                Collectors.toMap(UnplannedActivity::getId, Function.identity()));
        return records.stream().map(record -> {
            Long planId = record.getPlanItemId();
            if (planId != null) {
                return segmentView(record, titles.getOrDefault(planId, "生活计划项"), ownerDates.get(planId));
            }
            UnplannedActivity owner = owners.get(record.getUnplannedActivityId());
            return segmentView(record, owner.getName(), LocalDate.parse(owner.getBusinessDate()));
        }).toList();
    }

    private BusinessException timerConflict(ProblemCode code, ExecutionSegment timer) {
        List<SegmentConflict> details = timer == null ? List.<SegmentConflict>of() : conflictViews(List.of(timer));
        return new BusinessException(CONFLICT, code, "请核对当前运行中的计时",
            problem -> problem.setSegmentConflicts(details));
    }

    private ExecutionSegmentVO segmentView(ExecutionSegment segment) {
        return segmentViews(List.of(segment)).getFirst();
    }

    private static ExecutionSegmentVO segmentView(ExecutionSegment segment, String name, LocalDate ownerDate) {
        boolean planned = segment.getPlanItemId() != null;
        LocalDate actualDate = LocalDate.parse(segment.getBusinessDate());
        return new ExecutionSegmentVO(
            actualDate,
            actualDate.equals(ownerDate) ? null : ownerDate,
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

    private static Boolean timerPaused(List<ExecutionSegment> records) {
        // 手工补录和修改实际时刻不改变最后一次计时操作的结果。
        return records.stream()
            .filter(segment -> segment.getTimerPaused() != null)
            .max(Comparator.comparing(ExecutionSegment::getId))
            .filter(segment -> segment.getVoidedAt() == null && Boolean.TRUE.equals(segment.getTimerPaused()))
            .map(segment -> Boolean.TRUE)
            .orElse(null);
    }

    private void requireNoReviewPass(UnplannedActivity record) {
        boolean carried = record.getReviewSequenceId() != null
            && reviewPasses.activities(Set.of(record.getId())).containsKey(record.getId());
        if (carried) {
            throw new BusinessException(CONFLICT, ACTIVITY_HAS_REVIEW_PASS, "请先撤销达标，再修改复习关联或作废活动");
        }
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, LocalDate today) {
        return activityView(activity, today, false);
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, LocalDate today, boolean mcp) {
        ReviewRoundKey key = reviewKey(activity);
        LocalDate date = LocalDate.parse(activity.getBusinessDate());
        Map<ReviewRoundKey, RoundDetails> reviewByKey =
            key == null ? Map.of() : reviewRounds.rounds(Set.of(key), date);
        CarrierPass carried =
            mcp || key == null ? null : reviewPasses.activities(Set.of(activity.getId())).get(activity.getId());
        return activityView(activity, date.equals(today) || scheduleBacked(activity),
            schedule.tagRef(Long.toString(activity.getActivityTagId())),
            activitySegments(activity.getId()),
            activity.getTaskId() == null ? Map.of() : taskQueries.historicalPlanFacts(Set.of(activity.getTaskId())),
            reviewByKey, dispositionView(activeDisposition(ACTIVITY_ID_COLUMN, activity.getId())),
            audit.source(ACTIVITY, activity.getId(), DISPOSITION_FIELD, -1).orElse(null), carried, mcp);
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, boolean allowNewTimer,
        ActivityTagRefVO tag, List<ExecutionSegment> records, Map<Long, PlanTaskFacts> linkedTasks,
        Map<ReviewRoundKey, RoundDetails> reviewByKey, DispositionVO disposition, LastChange dispositionSource,
        CarrierPass carried, boolean mcp) {
        LocalDate date = LocalDate.parse(activity.getBusinessDate());
        boolean voided = activity.getVoidedAt() != null;
        TimeRange scheduleTimeRange = scheduleBacked(activity)
            ? new TimeRange(offset(activity.getScheduleStartAt()), offset(activity.getScheduleEndAt())) : null;
        String id = Long.toString(activity.getId());
        PlanTaskFacts linked = activity.getTaskId() == null ? null : linkedTasks.get(activity.getTaskId());
        ReviewRoundKey review = reviewKey(activity);
        List<PredecessorVO> executionDependencies = List.of();
        ArrayList<UnplannedActivityAction> allowed = new ArrayList<>();
        ArrayList<UnplannedActivityBlockedActionVO> blocked = new ArrayList<>();
        if (voided) {
            allowed.add(UnplannedActivityAction.RESTORE);
            allowed.add(UnplannedActivityAction.DELETE);
        } else {
            allowed.add(UnplannedActivityAction.EDIT);
            allowed.add(UnplannedActivityAction.ADD_SEGMENT);
            boolean running = records.stream().anyMatch(s -> s.getEndedAt() == null && s.getVoidedAt() == null);
            if (running) {
                allowed.add(UnplannedActivityAction.STOP_TIMER);
                blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.VOID,
                    UnplannedActivityBlockReason.TIMER_RUNNING));
            } else {
                if (allowNewTimer && !mcp && activity.getExecutionResult() == null) {
                    executionDependencies = linked != null && review == null ? linked.unmetPredecessors() : List.of();
                    UnplannedActivityBlockReason startBlock =
                        linked != null && linked.deleted() ? UnplannedActivityBlockReason.TASK_DELETED
                            : executionDependencies.isEmpty() ? null
                                : UnplannedActivityBlockReason.EXECUTION_DEPENDENCY_UNMET;
                    if (startBlock == null) {
                        allowed.add(UnplannedActivityAction.START_TIMER);
                    } else {
                        blocked
                            .add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.START_TIMER, startBlock));
                    }
                }
                allowed.add(UnplannedActivityAction.VOID);
            }
        }
        if (!voided && linked != null && linked.completable()) {
            allowed.add(UnplannedActivityAction.COMPLETE_TASK);
        }
        if (!voided && activity.getTaskId() == null) {
            blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.EDIT_DISPOSITION,
                UnplannedActivityBlockReason.NOT_LINKED_TO_TASK));
        } else if (!voided) {
            allowed.add(UnplannedActivityAction.EDIT_DISPOSITION);
        }
        TaskRefVO task = linked == null ? null
            : new TaskRefVO(text(activity.getTaskId()), linked.name(), linked.goalPath());
        RoundDetails round = review == null ? null : reviewByKey.get(review);
        if (!voided && round != null && round.activeCurrent()) {
            allowed.add(UnplannedActivityAction.CONFIRM_REVIEW_PASS);
        }
        activityReviewPassActions(carried, allowed, blocked);
        if (mcp) {
            allowed.removeIf(action -> action != UnplannedActivityAction.EDIT_DISPOSITION);
            blocked.removeIf(block -> block.action() != UnplannedActivityAction.EDIT_DISPOSITION);
        }
        return new UnplannedActivityVO(tag, actualSeconds(records),
            allowed, blocked, date, disposition, dispositionSource, executionDependencies,
            activity.getEstimatedProgress(), activity.getExecutionPosition(), activity.getIssue(), activity.getName(),
            mcp ? null : activity.getExecutionResult(),
            noteView(activity.getNote(), activity.getNoteVoidedAt()),
            round == null ? null : round.view(),
            scheduleTimeRange,
            records.stream().map(segment -> segmentView(segment, activity.getName(), date)).toList(), task, id,
            voided || mcp || activity.getExecutionResult() != null ? null : timerPaused(records), activity.getVersion(),
            voided);
    }

    private static boolean scheduleBacked(UnplannedActivity activity) {
        return activity.getScheduleStartAt() != null;
    }

    private static void activityReviewPassActions(CarrierPass carried, List<UnplannedActivityAction> allowed,
        List<UnplannedActivityBlockedActionVO> blocked) {
        if (carried == null) {
            return;
        }
        allowed.remove(UnplannedActivityAction.DELETE);
        allowed.remove(UnplannedActivityAction.VOID);
        blocked.removeIf(block -> block.action() == UnplannedActivityAction.VOID);
        blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.VOID,
            UnplannedActivityBlockReason.CARRIES_REVIEW_PASS));
        if (carried == CarrierPass.CAN_UNDO) {
            allowed.add(UnplannedActivityAction.UNDO_REVIEW_PASS);
        } else if (carried == CarrierPass.LATER_PASSED) {
            blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.UNDO_REVIEW_PASS,
                UnplannedActivityBlockReason.LATER_ROUND_PASSED));
        }
    }

    private Disposition activeDisposition(String ownerColumn, long ownerId) {
        return dispositions.selectOne(Wrappers.<Disposition>query().eq(ownerColumn, ownerId).isNull("cleared_at"));
    }

    private Map<Long, DispositionVO> dispositionViews(String ownerColumn, Collection<Long> ids,
        Function<Disposition, Long> ownerId) {
        return dispositions.selectList(Wrappers.<Disposition>query()
            .apply(ownerColumn + " IN (SELECT value FROM json_each({0}))", ids.toString())
            .isNull("cleared_at")).stream().collect(Collectors.toMap(ownerId, ExecutionServiceImpl::dispositionView));
    }

    private DispositionVO dispositionViewIfPresent(String ownerColumn, long id) {
        Disposition disposition = activeDisposition(ownerColumn, id);
        return disposition == null ? null : dispositionView(disposition);
    }

    private static DispositionVO dispositionView(Disposition row) {
        return row == null ? null : new DispositionVO(row.getKind(), row.getNotBeforeDate());
    }

    private static Change dispositionChange(Disposition row, DispositionDTO request) {
        DispositionVO proposed =
            request == null ? null : new DispositionVO(request.kind(), request.notBeforeDate().orElse(null));
        return new Change(DISPOSITION_FIELD, dispositionView(row), proposed);
    }

    private void saveDisposition(Disposition active, DispositionVO value, Long planItemId, Long activityId,
        LocalDate date, Instant now) {
        long timestamp = now.toEpochMilli();
        if (active == null) {
            Disposition record = new Disposition();
            record.setId(nextId(record));
            record.setPlanItemId(planItemId);
            record.setUnplannedActivityId(activityId);
            record.setBusinessDate(date);
            record.setKind(value.kind());
            record.setNotBeforeDate(value.notBeforeDate());
            record.setVersion(0L);
            record.setCreatedAt(timestamp);
            record.setUpdatedAt(timestamp);
            dispositions.insert(record);
            return;
        }
        if (value == null) {
            active.setClearedAt(timestamp);
        } else {
            active.setKind(value.kind());
            active.setNotBeforeDate(value.notBeforeDate());
        }
        active.setUpdatedAt(timestamp);
        requireUpdated(active.getVersion(), dispositions.updateById(active));
    }

    private static ExecutionNoteVO noteView(String note, Long voidedAt) {
        return note == null ? null : new ExecutionNoteVO(note, voidedAt != null);
    }

    private static Integer actualSeconds(List<ExecutionSegment> records) {
        OptionalLong elapsed = records.stream().filter(s -> s.getVoidedAt() == null && s.getEndedAt() != null)
            .mapToLong(s -> s.getEndedAt() - s.getStartedAt()).reduce(Long::sum);
        return elapsed.isEmpty() ? null : Math.toIntExact(elapsed.getAsLong() / 1000);
    }

    private void checkExecutionPatchVersion(String entity, long id, long version, Long baseVersion,
        List<Change> changes) {
        List<Change> versioned = changes.stream().filter(change -> !DISPOSITION_FIELD.equals(change.field()))
            .toList();
        if (!versioned.isEmpty()) {
            if (baseVersion == null) {
                throw invalid("baseVersion", "修改其他执行字段时必须提交 baseVersion");
            }
            checkVersion(entity, id, version, baseVersion, false, versioned);
        }
    }

    private void checkVersion(String entity, long id, long version, long baseVersion, boolean exact,
        List<Change> changes) {
        checkVersion(entity, id, version, baseVersion, VersionConflict.OperationEnum.MODIFY, exact, () -> changes);
    }

    private void checkVersion(String entity, long id, long version, long baseVersion,
        VersionConflict.OperationEnum operation, boolean exact, Supplier<List<Change>> changes) {
        if (version == baseVersion) {
            return;
        }
        List<VersionConflictField> fields = changes.get().stream()
            .flatMap(change -> fieldSource(entity, id, change.field(), baseVersion, version).stream().map(source -> {
                FieldValue current = fieldValue(change.field(), change.before());
                return operation == VersionConflict.OperationEnum.DELETE
                    ? VersionConflictField.deletion(change.field(), current, source)
                    : VersionConflictField.modification(change.field(), current,
                        fieldValue(change.field(), change.after()),
                        source);
            })).toList();
        if (exact || baseVersion > version || !fields.isEmpty()) {
            throw VersionConflict.failure("记录已经更新，请读取最新内容", version, operation, fields);
        }
    }

    private Optional<LastChange> fieldSource(String type, long id, String field, long baseVersion, long version) {
        return audit.source(type, id, field, baseVersion)
            .or(() -> NOTE_FIELD.equals(field)
                ? audit.fieldDeletionSource(type, id, NOTE_FIELD, baseVersion, version) : Optional.empty());
    }

    private static void requireUpdated(long previousVersion, int affectedRows) {
        if (affectedRows != 1) {
            throw VersionConflict.failure("记录已经更新，请读取最新内容", previousVersion,
                VersionConflict.OperationEnum.MODIFY, List.of());
        }
    }

    private void revise(long operation, String entity, long id, long version, List<Change> changes) {
        changes.stream().filter(Change::changed).forEach(
            change -> audit.revision(operation, entity, id, version, change.field(), change.before(), change.after()));
    }

    private FieldValue fieldValue(String field, Object value) {
        if (ACTIVITY_TAG_ID_FIELD.equals(field) && value instanceof String id) {
            ActivityTagRefVO tag = schedule.tagRef(id);
            return FieldValue.reference(new PreviewRefVO(RefTargetType.ACTIVITY_TAG, id, tag.name(), false));
        }
        return switch (value) {
            case null -> null;
            case ExecutionStatus status -> FieldValue.enumValue(status.name());
            case ActivityExecutionResult result -> FieldValue.enumValue(result.name());
            case Integer number -> FieldValue.integer(number);
            case LocalDate date -> FieldValue.date(date);
            case Boolean flag -> FieldValue.bool(flag);
            case OffsetDateTime time -> FieldValue.instant(time);
            case TimeRange range -> FieldValue.timeRange(range);
            case DispositionVO disposition -> FieldValue.disposition(disposition);
            case String text -> FieldValue.text(text);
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
        return BusinessException.legacyUnprocessableContent(ACTIVITY_TAG_UNAVAILABLE, "请选择已启用的活动标签");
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
            throw BusinessException.legacyUnprocessableContent(DATE_NOT_OPEN, "该业务日期尚未开始");
        }
    }

    private void requireCurrentDate(LocalDate date, Instant now) {
        if (ObjectUtil.notEqual(date, days.currentDate(now))) {
            throw BusinessException.legacyUnprocessableContent(START_OUTSIDE_BUSINESS_DATE, "仅可为当前业务日期开始计时");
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
            throw BusinessException.legacyUnprocessableContent(START_OUTSIDE_BUSINESS_DATE, "开始时刻须属于记录的业务日期");
        }
        checkEnd(start, end, now);
        return new SegmentRange(start, end);
    }

    private static void checkEnd(Instant start, Instant end, Instant now) {
        if (end.toEpochMilli() <= start.toEpochMilli() || end.isAfter(now)) {
            throw BusinessException.legacyUnprocessableContent(INVALID_TIME_RANGE, "结束时刻须晚于开始时刻且不晚于当前时刻");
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
