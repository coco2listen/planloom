package com.planloom.execution.service;

import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.SegmentConflict;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemKind;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.TaskRefVO;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.dayplan.service.DayPlanItemLookupService.CurrentItem;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.dto.ExecutionRequestDTO.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.CreatePlanItemSegmentDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.CreateQuickFeedbackDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.CreateScheduleActivityDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.CreateUnplannedActivityDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.CreateUnplannedActivitySegmentDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.DispositionDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.RecordActivityResultDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.StartPlanItemTimerDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.StartUnplannedActivityTimerDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.StopTimerDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdateDispositionDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdateExecutionSegmentDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdateQuickFeedbackDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdateUnplannedActivityDTO;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.model.enums.ExecutionEnums.ActivityExecutionResult;
import com.planloom.execution.model.enums.ExecutionEnums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus;
import com.planloom.execution.model.enums.ExecutionEnums.QuickFeedbackKind;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentState;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentVoidSource;
import com.planloom.execution.model.enums.ExecutionEnums.UnplannedActivityAction;
import com.planloom.execution.model.enums.ExecutionEnums.UnplannedActivityBlockReason;
import com.planloom.execution.model.vo.ExecutionResponseVO.DispositionVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionNoteVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.PlanItemExecutionVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.QuickFeedbackVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.UnplannedActivityBlockedActionVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.UnplannedActivityDeletionPreviewVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.UnplannedActivityVO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ReviewRefDTO;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierPass;
import com.planloom.repetition.service.ReviewPassLookupService.RoundPass;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.repetition.service.ReviewRoundQueryService.RoundDetails;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.EffectiveSlotVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.PredecessorVO;
import com.planloom.task.service.TaskCompletionService;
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
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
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
import static com.planloom.common.exception.ProblemCode.RECORD_NOT_VOIDED;
import static com.planloom.common.exception.ProblemCode.RECORD_VOIDED;
import static com.planloom.common.exception.ProblemCode.REFERENCE_INVALID;
import static com.planloom.common.exception.ProblemCode.RUNNING_TIMER_CHANGED;
import static com.planloom.common.exception.ProblemCode.SEGMENT_OVERLAP;
import static com.planloom.common.exception.ProblemCode.START_OUTSIDE_BUSINESS_DATE;
import static com.planloom.common.exception.ProblemCode.TIMER_RUNNING;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus.COMPLETED;
import static com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus.INCOMPLETE;
import static com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus.IN_PROGRESS;
import static com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus.NOT_STARTED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExecutionService {
    private static final String SLEEP_CODE = "SLEEP";
    private static final String PLAN_ITEM_ID_COLUMN = "plan_item_id";
    private static final String ACTIVITY_ID_COLUMN = "unplanned_activity_id";
    private static final String SELF_VOIDED = "SELF";
    private static final String ACTIVITY_VOIDED = "ACTIVITY";
    private static final long MILLIS_PER_SECOND = 1000L;

    private final BusinessDayService days;
    private final Clock clock;
    private final DayPlanItemLookupService items;
    private final ExecutionSegmentMapper segments;
    private final ApplicationEventPublisher events;
    private final IdentifierGenerator ids;
    private final PlanItemMapper planItems;
    private final ScheduleService schedule;
    private final UnplannedActivityMapper activities;
    private final TaskQueryService taskQueries;
    private final TaskCompletionService taskCompletion;
    private final ReviewRoundQueryService reviewRounds;
    private final ReviewPassLookupService reviewPasses;

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void preserveDeletedTaskName(long id, String name) {
        activities.preserveTaskName(id, name);
    }

    public PlanItemExecutionVO planItemExecution(long planItemId, String title, LocalDate ownerDate) {
        return planItemExecutions(Map.of(planItemId, title), ownerDate).get(planItemId);
    }

    public Map<Long, PlanItemExecutionVO> planItemExecutions(Map<Long, String> titles, LocalDate ownerDate) {
        if (titles.isEmpty()) {
            return Map.of();
        }
        String keyJson = titles.keySet().toString();
        Map<Long, List<ExecutionSegment>> grouped = segments.selectList(Wrappers.<ExecutionSegment>query()
            .apply("plan_item_id IN (SELECT value FROM json_each({0}))", keyJson)
            .orderByAsc("started_at", "id")).stream()
            .collect(Collectors.groupingBy(ExecutionSegment::getPlanItemId));
        return planItems.selectList(Wrappers.<PlanItem>query()
            .apply("id IN (SELECT value FROM json_each({0}))", keyJson)).stream()
            .collect(Collectors.toMap(PlanItem::getId, item -> {
                List<ExecutionSegment> recs = grouped.getOrDefault(item.getId(), List.of());
                return new PlanItemExecutionVO(actualSeconds(recs), dispositionView(item.getDispositionKind(),
                    item.getNotBeforeDate()), item.getEstimatedProgress(), item.getExecutionPosition(),
                    item.getIssue(), item.getNote() == null ? null : new ExecutionNoteVO(item.getNote(), false),
                    quickFeedbackFromPlanItem(item),
                    recs.stream().map(s -> segmentView(s, titles.get(item.getId()), ownerDate)).toList(),
                    item.getStatus(), item.getStatus() == IN_PROGRESS ? timerPaused(recs) : null, 0L);
            }));
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void deleteVoidedPlanSegments(long planItemId) {
        segments.delete(Wrappers.<ExecutionSegment>query().eq(PLAN_ITEM_ID_COLUMN, planItemId).isNotNull("voided_at"));
    }

    public List<UnplannedActivityVO> unplannedActivities(LocalDate date, LocalDate currentDate) {
        return unplannedActivities(date, date.equals(currentDate), true);
    }

    public List<UnplannedActivityVO> unplannedActivitiesForReview(LocalDate date) {
        return unplannedActivities(date, false, false);
    }

    public Optional<ExecutionSegmentVO> runningTimer() {
        return Optional.ofNullable(running()).map(this::segmentView);
    }

    public Optional<String> runningTimerRevision() {
        ExecutionSegment active = segments.selectOne(Wrappers.<ExecutionSegment>query()
            .select("id", "updated_at").isNull("ended_at").isNull("voided_at"));
        return Optional.ofNullable(active).map(s -> s.getId() + ":" + s.getUpdatedAt());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO ensureScheduleActivity(LocalDate date, CreateScheduleActivityDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        LocalDate today = days.currentDate(now);
        Instant start = request.timeRange().startAt().toInstant();
        Instant end = request.timeRange().endAt().toInstant();
        long startAt = start.toEpochMilli();
        long endAt = end.toEpochMilli();
        if (startAt >= endAt) {
            throw BusinessException.legacyUnprocessableContent(INVALID_TIME_RANGE, "时段与有效作息卡不匹配");
        }
        UnplannedActivity existing = activities.selectOne(Wrappers.<UnplannedActivity>query()
            .eq("business_date", date.toString()).eq("activity_tag_id", request.activityTagId())
            .eq("schedule_start_at", startAt).eq("schedule_end_at", endAt));
        if (existing != null) {
            return activityView(existing, today);
        }
        ActivityTagRefVO tag = scheduleCardTag(date, request.activityTagId(), start, end);
        days.fix(date);
        UnplannedActivity record = new UnplannedActivity();
        record.setId(ids.nextId(record).longValue());
        record.setBusinessDate(date.toString());
        record.setName(tag.name());
        record.setActivityTagId(Long.parseLong(tag.activityTagId()));
        record.setScheduleStartAt(startAt);
        record.setScheduleEndAt(endAt);
        record.setCreatedAt(now.toEpochMilli());
        record.setUpdatedAt(now.toEpochMilli());
        activities.insert(record);
        return activityView(record, today);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO createUnplannedActivity(LocalDate date, CreateUnplannedActivityDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        LocalDate today = days.currentDate(now);
        ensureOpen(date, today);
        Long taskId = linkedTaskId(request.taskId());
        ReviewRoundKey review = reviewKey(request.review());
        validateActivityReview(taskId, review);
        Day day = days.fix(date);
        UnplannedActivity record = new UnplannedActivity();
        record.setId(ids.nextId(record).longValue());
        record.setBusinessDate(date.toString());
        record.setName(activityName(request.name()));
        record.setActivityTagId(enabledTag(request.activityTagId()));
        record.setTaskId(taskId);
        record.setReviewSequenceId(review == null ? null : review.sequenceId());
        record.setReviewRound(review == null ? null : review.round());
        record.setNote(request.note());
        record.setCreatedAt(now.toEpochMilli());
        record.setUpdatedAt(now.toEpochMilli());
        activities.insert(record);
        if (request.timeRange() != null) {
            insertSegment(null, record.getId(), date, resolve(request.timeRange(), day, now), null, now);
        }
        return activityView(record, today);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO updateUnplannedActivity(long id, UpdateUnplannedActivityDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        UnplannedActivity record = activity(id);
        requireActive(record.getVoidedAt());
        if (record.getScheduleStartAt() != null) {
            boolean identity =
                request.name() != null || request.activityTagId() != null || request.taskId().isPresent();
            boolean reviewFields = request.review().isPresent() || request.disposition().isPresent();
            if (identity || reviewFields) {
                throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "作息卡只支持修改备注");
            }
        }
        boolean dispositionSubmitted = request.disposition().isPresent();
        boolean taskSubmitted = request.taskId().isPresent();
        boolean basicSubmitted = request.name() != null || request.activityTagId() != null || taskSubmitted;
        boolean extraSubmitted = request.review().isPresent() || request.note().isPresent() || dispositionSubmitted;
        if (!basicSubmitted && !extraSubmitted) {
            throw invalid("name", "至少提交一个可修改字段");
        }
        String name = request.name() == null ? record.getName() : activityName(request.name());
        Long tag = request.activityTagId() == null ? record.getActivityTagId() : enabledTag(request.activityTagId());
        Long taskId = taskSubmitted ? linkedTaskId(request.taskId().orElse(null)) : record.getTaskId();
        DispositionVO active = dispositionView(record.getDispositionKind(), record.getNotBeforeDate());
        DispositionVO proposed = dispositionSubmitted ? dispositionView(request.disposition().orElse(null)) : active;
        boolean submitted = dispositionSubmitted || taskSubmitted;
        if (taskId == null && proposed != null && submitted) {
            throw new BusinessException(CONFLICT, DISPOSITION_REQUIRES_TASK, "关联任务后才能记录处置意愿");
        }
        ReviewRoundKey previousReview = reviewKey(record);
        ReviewRoundKey review =
            request.review().isPresent() ? reviewKey(request.review().orElse(null)) : previousReview;
        String note = request.note().orElse(record.getNote());
        boolean referenceChanged = !Objects.equals(previousReview, review)
            || !Objects.equals(record.getTaskId(), taskId);
        if (referenceChanged) {
            requireNoReviewPass(record);
            validateActivityReview(taskId, review);
            if (taskId != null && review == null && segments.exists(Wrappers.<ExecutionSegment>query()
                .eq(ACTIVITY_ID_COLUMN, id).isNull("ended_at").isNull("voided_at"))) {
                requireTaskCanStart(taskId, true);
            }
        }
        boolean fieldsChanged = !Objects.equals(active, proposed) || !Objects.equals(record.getName(), name)
            || !Objects.equals(record.getActivityTagId(), tag) || !Objects.equals(record.getNote(), note);
        if (referenceChanged || fieldsChanged) {
            record.setDispositionKind(proposed == null ? null : proposed.kind());
            record.setNotBeforeDate(proposed == null ? null : proposed.notBeforeDate());
            record.setName(name);
            record.setActivityTagId(tag);
            record.setTaskId(taskId);
            record.setReviewSequenceId(review == null ? null : review.sequenceId());
            record.setReviewRound(review == null ? null : review.round());
            record.setNote(note);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(activities.updateById(record));
        }
        return activityView(record, days.currentDate(now));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO updateUnplannedActivityDisposition(long id, UpdateDispositionDTO request) {
        return updateUnplannedActivity(id, UpdateUnplannedActivityDTO.builder()
            .baseVersion(request.baseVersion()).disposition(request.disposition()).build());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO recordActivityResult(long id, RecordActivityResultDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        UnplannedActivity record = activity(id);
        if (request.result() == ActivityExecutionResult.COMPLETED && reviewKey(record) != null) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "请通过复习达标确认完成");
        }
        boolean canCompleteTask = request.result() == ActivityExecutionResult.COMPLETED
            && record.getTaskId() != null && reviewKey(record) == null;
        if (request.taskCompletion() != null && !canCompleteTask) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "该活动不支持同时完成任务");
        }
        finishActivity(record, request.result(), request.stopRunningSegmentId(), now);
        if (request.taskCompletion() != null) {
            taskCompletion.completeLinked(record.getTaskId(), request.taskCompletion(), now);
        }
        return activityView(activity(id), days.currentDate(now));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void completeReviewCarrier(boolean planItem, long id, String segmentId, Instant now) {
        if (planItem) {
            PlanItem record = planItem(id);
            stopOwnedTimer(id, true, segmentId, now);
            changeExecutionStatus(record, COMPLETED, now);
        } else {
            finishActivity(activity(id), ActivityExecutionResult.COMPLETED, segmentId, now);
        }
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO setActivityVoided(long id, boolean voided) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        UnplannedActivity record = activity(id);
        requireVoidState(record.getVoidedAt(), voided);
        List<ExecutionSegment> selected = ownerSegments(ACTIVITY_ID_COLUMN, id).stream().filter(segment -> voided
            ? segment.getVoidedAt() == null : ACTIVITY_VOIDED.equals(segment.getVoidSource())).toList();
        if (voided) {
            requireNoReviewPass(record);
            selected.stream().filter(s -> s.getEndedAt() == null).findFirst().ifPresent(s -> {
                throw timerConflict(TIMER_RUNNING, s);
            });
        } else {
            requireNoOverlap(restoreConflicts(selected));
        }
        record.setVoidedAt(voided ? now.toEpochMilli() : null);
        record.setUpdatedAt(now.toEpochMilli());
        requireUpdated(activities.updateById(record));
        for (ExecutionSegment segment : selected) {
            changeSegmentVoid(segment, voided ? ACTIVITY_VOIDED : null, now);
        }
        return activityView(record, days.currentDate(now));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO clearActivityNote(long id, boolean requireActiveRecord) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        UnplannedActivity record = activity(id);
        if (requireActiveRecord) {
            requireActive(record.getVoidedAt());
        }
        if (record.getNote() == null) {
            throw missing("找不到执行备注");
        }
        record.setNote(null);
        record.setUpdatedAt(now.toEpochMilli());
        requireUpdated(activities.updateById(record));
        return requireActiveRecord ? activityView(record, days.currentDate(now)) : null;
    }

    public UnplannedActivityDeletionPreviewVO previewActivityDeletion(long id) {
        return inspectDeletion(activity(id)).preview();
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteActivity(long id) {
        DeletionImpact impact = inspectDeletion(activity(id));
        if (impact.preview().blockedReasons().contains(UnplannedActivityBlockReason.CARRIES_REVIEW_PASS)) {
            throw new BusinessException(CONFLICT, ACTIVITY_HAS_REVIEW_PASS, "活动仍承载有效的复习达标");
        }
        if (!impact.preview().deletable()) {
            throw new BusinessException(CONFLICT, RECORD_NOT_VOIDED, "请先作废计划外活动");
        }
        impact.segments().forEach(s -> segments.deleteById(s.getId()));
        activities.deleteById(id);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemExecution(long id, UpdatePlanItemExecutionDTO request, Instant now) {
        CurrentItem item = currentItem(id);
        boolean dispositionSubmitted = request.disposition().isPresent();
        if (dispositionSubmitted && item.kind() == PlanItemKind.LIFE) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "该计划项不支持此执行字段");
        }
        if (dispositionSubmitted) {
            ensureOpen(item.date(), days.currentDate(now));
        }
        if (!request.note().isPresent() && !dispositionSubmitted) {
            throw invalid("note", "至少提交一个可修改字段");
        }
        PlanItem record = planItem(id);
        DispositionVO active = dispositionView(record.getDispositionKind(), record.getNotBeforeDate());
        DispositionVO proposed = dispositionSubmitted ? dispositionView(request.disposition().orElse(null)) : active;
        String note = request.note().orElse(record.getNote());
        if (!Objects.equals(active, proposed) || !Objects.equals(record.getNote(), note)) {
            requireUpdated(items.updateNoteAndDisposition(id, note,
                proposed == null ? null : proposed.kind(), proposed == null ? null : proposed.notBeforeDate(), now));
        }
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemDisposition(long id, UpdateDispositionDTO request, Instant now) {
        updatePlanItemExecution(id, UpdatePlanItemExecutionDTO.builder()
            .baseVersion(request.baseVersion()).disposition(request.disposition()).build(), now);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemStatus(long id, UpdateExecutionStatusDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        CurrentItem item = currentItem(id);
        PlanItem record = planItem(id);
        boolean hasActive = segments.exists(Wrappers.<ExecutionSegment>query()
            .eq(PLAN_ITEM_ID_COLUMN, id).isNull("voided_at"));
        if (request.status() == NOT_STARTED && hasActive) {
            throw new BusinessException(CONFLICT, EXECUTION_STATUS_INCONSISTENT, "已有有效的执行时段");
        }
        if (request.status() == IN_PROGRESS && record.getStatus() != IN_PROGRESS) {
            requireTaskCanStart(item.taskId(), item.kind() == PlanItemKind.TASK);
        }
        stopOwnedTimer(id, true, request.stopRunningSegmentId(), now);
        changeExecutionStatus(record, request.status(), now);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public long completeLinkedTaskItem(long id, CompletePlanItemWithTaskDTO request, Instant now) {
        CurrentItem item = currentItem(id);
        if (item.kind() != PlanItemKind.TASK || item.taskId() == null) {
            throw BusinessException.legacyUnprocessableContent(NOT_LINKED_TO_TASK, "该计划项不支持确认关联任务完成");
        }
        PlanItem record = planItem(id);
        stopOwnedTimer(id, true, request.stopRunningSegmentId(), now);
        changeExecutionStatus(record, COMPLETED, now);
        return item.taskId();
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void deletePlanItemNote(long id, boolean requireCurrent) {
        if (requireCurrent) {
            currentItem(id);
        }
        if (planItem(id).getNote() == null) {
            throw missing("找不到执行备注");
        }
        requireUpdated(items.clearNote(id, Instant.ofEpochMilli(clock.millis())));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO createQuickFeedback(long id, boolean planned, CreateQuickFeedbackDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        List<QuickFeedbackVO> active;
        if (planned) {
            CurrentItem item = currentItem(id);
            ensureOpen(item.date(), days.currentDate(now));
            if (item.kind() == PlanItemKind.LIFE) {
                throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "快捷反馈适用于任务和复习计划项");
            }
            active = quickFeedbackFromPlanItem(planItem(id));
        } else {
            UnplannedActivity record = activity(id);
            ensureOpen(LocalDate.parse(record.getBusinessDate()), days.currentDate(now));
            active = activityFeedback(record);
        }
        QuickFeedbackKind kind = request.kind();
        validateFeedbackFields(kind, request.reasonableMinutes() != null, request.reconsiderDate() != null);
        QuickFeedbackKind opp = switch (kind) {
            case TIME_SHORT -> QuickFeedbackKind.TIME_LONG;
            case TIME_LONG -> QuickFeedbackKind.TIME_SHORT;
            case NOT_NOW -> null;
        };
        QuickFeedbackVO previous = active.stream().filter(row -> row.kind() == opp).findFirst().orElse(null);
        String previousId = previous == null ? null : previous.quickFeedbackId();
        if (request.replaces() != null && !Objects.equals(previousId, request.replaces().quickFeedbackId())) {
            throw BusinessException.legacyUnprocessableContent(REFERENCE_INVALID, "要替换的快捷反馈与本次操作不匹配");
        }
        if (previous != null && request.replaces() == null) {
            throw new BusinessException(CONFLICT, QUICK_FEEDBACK_EXCLUSIVE, "请确认替换互斥的快捷反馈",
                problem -> problem.setConflictingQuickFeedback(previous));
        }
        saveFeedback(id, planned, kind, true, request.reasonableMinutes(), request.reconsiderDate(), now);
        return quickFeedbackView(kind, planned ? Long.toString(id) : null,
            planned ? null : Long.toString(id), request.reasonableMinutes(), request.reconsiderDate());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO updateQuickFeedback(long id, boolean planned, QuickFeedbackKind kind,
        UpdateQuickFeedbackDTO request) {
        QuickFeedbackVO record = requireFeedback(planned ? quickFeedbackFromPlanItem(planItem(id))
            : activityFeedback(activity(id)), kind);
        boolean minutes = request.reasonableMinutes().isPresent();
        boolean date = request.reconsiderDate().isPresent();
        if (!minutes && !date) {
            throw invalid("reasonableMinutes", "至少提交一个可修改字段");
        }
        validateFeedbackFields(record.kind(), minutes, date);
        Integer newMinutes = request.reasonableMinutes().orElse(record.reasonableMinutes());
        LocalDate newDate = request.reconsiderDate().orElse(record.reconsiderDate());
        saveFeedback(id, planned, record.kind(), true, newMinutes, newDate, Instant.ofEpochMilli(clock.millis()));
        return quickFeedbackView(record.kind(), record.planItemId(), record.unplannedActivityId(),
            newMinutes, newDate);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO clearQuickFeedback(long id, boolean planned, QuickFeedbackKind kind) {
        QuickFeedbackVO record = requireFeedback(planned ? quickFeedbackFromPlanItem(planItem(id))
            : activityFeedback(activity(id)), kind);
        saveFeedback(id, planned, kind, false, null, null, Instant.ofEpochMilli(clock.millis()));
        return new QuickFeedbackVO(kind, record.planItemId(), record.quickFeedbackId(), null, null, 0L, true, null);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO startPlanItemTimer(long id, StartPlanItemTimerDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        CurrentItem item = currentItem(id);
        PlanItem record = planItem(id);
        boolean hasEnded = record.getStatus() == COMPLETED || record.getStatus() == INCOMPLETE;
        if (hasEnded && !Boolean.TRUE.equals(request.resumeExecution())) {
            throw new BusinessException(CONFLICT, EXECUTION_NOT_RESUMED, "请先确认恢复执行");
        }
        requireTaskCanStart(item.taskId(), item.kind() == PlanItemKind.TASK);
        stopForSwitch(request.stopRunningSegmentId(), now);
        LocalDate actualDate = days.currentDate(now);
        days.fix(actualDate);
        long segmentId = insertSegment(id, null, actualDate, new SegmentRange(now, null), item.endAt(), now);
        changeExecutionStatus(record, IN_PROGRESS, now);
        return segmentView(segment(segmentId));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO startActivityTimer(long id, StartUnplannedActivityTimerDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        UnplannedActivity record = activity(id);
        requireActive(record.getVoidedAt());
        LocalDate date = LocalDate.parse(record.getBusinessDate());
        LocalDate actualDate = days.currentDate(now);
        if (record.getScheduleStartAt() == null && ObjectUtil.notEqual(date, actualDate)) {
            throw BusinessException.legacyUnprocessableContent(START_OUTSIDE_BUSINESS_DATE, "仅可为当前业务日期开始计时");
        }
        if (record.getExecutionResult() != null) {
            throw new BusinessException(CONFLICT, EXECUTION_NOT_RESUMED, "该活动已记录本次结果");
        }
        requireTaskCanStart(record.getTaskId(), reviewKey(record) == null);
        stopForSwitch(request.stopRunningSegmentId(), now);
        days.fix(actualDate);
        long segmentId = insertSegment(null, id, actualDate, new SegmentRange(now, null),
            record.getScheduleEndAt(), now);
        return segmentView(segment(segmentId));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO stopTimer(long id, StopTimerDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        ExecutionSegment record = segment(id);
        if (record.getEndedAt() != null || record.getVoidedAt() != null) {
            throw timerConflict(RUNNING_TIMER_CHANGED, running());
        }
        Instant end = request.endedAt() == null ? now : resolve(request.endedAt(),
            days.day(LocalDate.parse(record.getBusinessDate())).zone());
        stop(record, end, Boolean.TRUE.equals(request.pause()), now);
        return segmentView(record);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO createPlanItemSegment(long id, CreatePlanItemSegmentDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        CurrentItem item = currentItem(id);
        PlanItem execution = planItem(id);
        long segmentId = insertSegment(id, null, item.date(),
            resolve(request.timeRange(), days.day(item.date()), now), null, now);
        if (execution.getStatus() == NOT_STARTED) {
            changeExecutionStatus(execution, IN_PROGRESS, now);
        }
        return segmentView(segment(segmentId));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO createActivitySegment(long id, CreateUnplannedActivitySegmentDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        UnplannedActivity record = activity(id);
        requireActive(record.getVoidedAt());
        LocalDate date = LocalDate.parse(record.getBusinessDate());
        long segmentId = insertSegment(null, id, date, resolve(request.timeRange(), days.day(date), now), null, now);
        return segmentView(segment(segmentId));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO updateSegment(long id, UpdateExecutionSegmentDTO request) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        ExecutionSegment record = segment(id);
        requireActive(record.getVoidedAt());
        if (record.getEndedAt() == null) {
            throw timerConflict(TIMER_RUNNING, record);
        }
        Day day = days.day(LocalDate.parse(record.getBusinessDate()));
        Instant start = keepOriginalPrecision(resolve(request.timeRange().start(), day.zone()), record.getStartedAt());
        Instant end = keepOriginalPrecision(resolve(request.timeRange().end(), day.zone()), record.getEndedAt());
        SegmentRange range = validateRange(start, end, day, now);
        long updatedStart = range.start().toEpochMilli();
        long updatedEnd = range.end().toEpochMilli();
        requireNoOverlap(segments.overlaps(updatedStart, updatedEnd, id));
        if (updatedStart != record.getStartedAt() || updatedEnd != record.getEndedAt()) {
            if (updatedEnd != record.getEndedAt()) {
                requireReviewCompletionDateUnchanged(record, updatedEnd);
            }
            record.setStartedAt(updatedStart);
            record.setEndedAt(updatedEnd);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(segments.updateById(record));
        }
        return segmentView(record);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO setSegmentVoided(long id, boolean voided) {
        Instant now = Instant.ofEpochMilli(clock.millis());
        ExecutionSegment record = segment(id);
        requireVoidState(record.getVoidedAt(), voided);
        if (record.getEndedAt() == null) {
            throw timerConflict(TIMER_RUNNING, record);
        }
        if (!voided) {
            if (record.getUnplannedActivityId() != null) {
                requireActive(activity(record.getUnplannedActivityId()).getVoidedAt());
            }
            requireNoOverlap(segments.overlaps(record.getStartedAt(), record.getEndedAt(), id));
        }
        requireReviewCompletionDateUnchanged(record, voided ? null : record.getEndedAt());
        changeSegmentVoid(record, voided ? SELF_VOIDED : null, now);
        if (!voided && record.getPlanItemId() != null) {
            PlanItem pi = planItem(record.getPlanItemId());
            if (pi.getStatus() == NOT_STARTED) {
                changeExecutionStatus(pi, IN_PROGRESS, now);
            }
        }
        return segmentView(record);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteSegment(long id) {
        ExecutionSegment segment = segment(id);
        if (segment.getEndedAt() == null) {
            throw timerConflict(TIMER_RUNNING, segment);
        }
        if (segment.getVoidedAt() == null) {
            requireReviewCompletionDateUnchanged(segment, null);
        }
        segments.deleteById(id);
    }

    public ReviewCarrierFacts reviewCarrier(long activityId) {
        UnplannedActivity record = activity(activityId);
        return new ReviewCarrierFacts(LocalDate.parse(record.getBusinessDate()), record.getTaskId(),
            record.getReviewSequenceId(), record.getReviewRound(), record.getVoidedAt() != null);
    }

    public static List<QuickFeedbackVO> quickFeedbackFromPlanItem(PlanItem item) {
        return projectFeedback(Long.toString(item.getId()), null, item.getTimeShort(), item.getTimeLong(),
            item.getReasonableMinutes(), item.getNotNow(), item.getReconsiderDate());
    }

    public static List<QuickFeedbackVO> quickFeedbackFromActivity(UnplannedActivity activity) {
        return projectFeedback(null, Long.toString(activity.getId()), activity.getTimeShort(), activity.getTimeLong(),
            activity.getReasonableMinutes(), activity.getNotNow(), activity.getReconsiderDate());
    }

    private static List<QuickFeedbackVO> projectFeedback(String planItemId, String activityId, Boolean timeShort,
        Boolean timeLong, Integer minutes, Boolean notNow, LocalDate date) {
        List<QuickFeedbackVO> feedback = new ArrayList<>(2);
        if (Boolean.TRUE.equals(timeShort)) {
            feedback.add(quickFeedbackView(QuickFeedbackKind.TIME_SHORT, planItemId, activityId, null, null));
        }
        if (Boolean.TRUE.equals(timeLong)) {
            feedback.add(quickFeedbackView(QuickFeedbackKind.TIME_LONG, planItemId, activityId, minutes, null));
        }
        if (Boolean.TRUE.equals(notNow)) {
            feedback.add(quickFeedbackView(QuickFeedbackKind.NOT_NOW, planItemId, activityId, null, date));
        }
        return feedback;
    }

    private static QuickFeedbackVO quickFeedbackView(QuickFeedbackKind kind, String planItemId, String activityId,
        Integer minutes, LocalDate reconsiderDate) {
        String ownerId = planItemId == null ? activityId : planItemId;
        return new QuickFeedbackVO(kind, planItemId, ownerId + "-" + kind.name(), minutes, reconsiderDate, 0L, false,
            activityId);
    }

    private List<UnplannedActivityVO> unplannedActivities(
        LocalDate date, boolean allowNewTimer, boolean allowScheduleTimer) {
        List<UnplannedActivity> records = activities.selectList(Wrappers.<UnplannedActivity>query()
            .eq("business_date", date.toString()).orderByAsc("id"));
        if (records.isEmpty()) {
            return List.of();
        }
        List<Long> activityIds = records.stream().map(UnplannedActivity::getId).toList();
        Map<Long, List<ExecutionSegment>> byActivity = segments.selectList(Wrappers.<ExecutionSegment>query()
            .in(ACTIVITY_ID_COLUMN, activityIds).orderByAsc("started_at", "id")).stream()
            .collect(Collectors.groupingBy(ExecutionSegment::getUnplannedActivityId));
        Map<Long, ActivityTagRefVO> tags = schedule.tagReferences(records.stream()
            .map(UnplannedActivity::getActivityTagId).collect(Collectors.toSet()));
        Map<Long, PlanTaskFacts> linkedTasks = taskQueries.historicalPlanFacts(records.stream()
            .map(UnplannedActivity::getTaskId).filter(Objects::nonNull).collect(Collectors.toSet()));
        Map<ReviewRoundKey, RoundDetails> reviewByKey = reviewRounds.rounds(records.stream()
            .map(ExecutionService::reviewKey).filter(Objects::nonNull).collect(Collectors.toSet()), date);
        Map<Long, CarrierPass> carried = reviewPasses.activities(records.stream()
            .filter(r -> r.getReviewSequenceId() != null).map(UnplannedActivity::getId).collect(Collectors.toSet()));
        return records.stream()
            .map(a -> activityView(a, allowNewTimer || allowScheduleTimer && a.getScheduleStartAt() != null,
                tags.get(a.getActivityTagId()), byActivity.getOrDefault(a.getId(), List.of()),
                linkedTasks, reviewByKey, dispositionView(a.getDispositionKind(), a.getNotBeforeDate()),
                carried.get(a.getId())))
            .toList();
    }

    private ActivityTagRefVO scheduleCardTag(LocalDate date, String tagId, Instant start, Instant end) {
        Instant coveredUntil = start;
        Boolean fixed = null;
        for (EffectiveSlotVO slot : schedule.effectiveDay(date).slots()) {
            ActivityTagRefVO tag = slot.activityTag();
            Instant slotStart = slot.timeRange().startAt().toInstant();
            Instant slotEnd = slot.timeRange().endAt().toInstant();
            boolean coversNext = slotEnd.isAfter(coveredUntil) && !slotStart.isAfter(coveredUntil);
            boolean sameTag = tag != null && tag.activityTagId().equals(tagId) && !SLEEP_CODE.equals(tag.builtinCode());
            boolean displayable = tag != null && (slot.fixedOccupied() || tag.category() != ActivityTagCategory.TASK);
            boolean sameOccupation = fixed == null || fixed.equals(slot.fixedOccupied());
            if (!coversNext || !sameTag || !displayable || !sameOccupation) {
                continue;
            }
            if (!slotEnd.isBefore(end)) {
                return tag;
            }
            coveredUntil = slotEnd;
            fixed = slot.fixedOccupied();
        }
        throw BusinessException.legacyUnprocessableContent(INVALID_TIME_RANGE, "时段与有效作息卡不匹配");
    }

    private void finishActivity(UnplannedActivity record, ActivityExecutionResult result, String boundId, Instant now) {
        requireActive(record.getVoidedAt());
        stopOwnedTimer(record.getId(), false, boundId, now);
        if (record.getExecutionResult() != result) {
            record.setExecutionResult(result);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(activities.updateById(record));
        }
    }

    private DeletionImpact inspectDeletion(UnplannedActivity activity) {
        long id = activity.getId();
        List<ExecutionSegment> rows = segments.selectList(Wrappers.<ExecutionSegment>query()
            .eq(ACTIVITY_ID_COLUMN, id).orderByAsc("id"));
        List<UnplannedActivityBlockReason> blockers = new ArrayList<>();
        if (activity.getVoidedAt() == null) {
            blockers.add(UnplannedActivityBlockReason.NOT_VOIDED);
        }
        if (rows.stream().anyMatch(s -> s.getEndedAt() == null && s.getVoidedAt() == null)) {
            blockers.add(UnplannedActivityBlockReason.TIMER_RUNNING);
        }
        if (reviewPasses.hasActivityPass(id)) {
            blockers.add(UnplannedActivityBlockReason.CARRIES_REVIEW_PASS);
        }
        return new DeletionImpact(new UnplannedActivityDeletionPreviewVO(Long.toString(id), blockers.isEmpty(),
            blockers, rows.size(), activity.getDispositionKind() == null ? 0 : 1, 0), rows);
    }

    private void saveFeedback(long id, boolean planned, QuickFeedbackKind kind, boolean active,
        Integer minutes, LocalDate date, Instant now) {
        if (planned) {
            requireUpdated(items.saveFeedback(id, kind, active, minutes, date, now));
            return;
        }
        UpdateWrapper<UnplannedActivity> update = Wrappers.<UnplannedActivity>update()
            .eq("id", id).set("updated_at", now.toEpochMilli());
        UpdateWrapper<UnplannedActivity> fields = switch (kind) {
            case TIME_SHORT, TIME_LONG -> update
                .set("time_short", active && kind == QuickFeedbackKind.TIME_SHORT)
                .set("time_long", active && kind == QuickFeedbackKind.TIME_LONG)
                .set("reasonable_minutes", minutes);
            case NOT_NOW -> update.set("not_now", active).set("reconsider_date", date);
        };
        requireUpdated(activities.update(fields));
    }

    private void validateActivityReview(Long taskId, ReviewRoundKey key) {
        if (key == null) {
            return;
        }
        if (taskId == null) {
            throw BusinessException.legacyUnprocessableContent(NOT_LINKED_TO_TASK, "标记为复习前需要关联任务");
        }
        requireLiveTask(taskId);
        reviewRounds.validateActivityRound(taskId, key);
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

    private void requireLiveTask(long taskId) {
        if (!taskQueries.referencesExist(Set.of(taskId))) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务已删除");
        }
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
            throw new BusinessException(UNPROCESSABLE_CONTENT, REFERENCE_INVALID, "关联任务已删除");
        }
        List<PredecessorVO> unmet = facts.unmetPredecessors();
        if (!unmet.isEmpty()) {
            throw new BusinessException(CONFLICT, EXECUTION_DEPENDENCY_UNMET, "前置任务尚未完成，暂不能开始执行",
                problem -> problem.setExecutionDependencies(unmet));
        }
    }

    private List<ExecutionSegment> ownerSegments(String column, long id) {
        return segments.selectList(Wrappers.<ExecutionSegment>query().eq(column, id).orderByAsc("started_at", "id"));
    }

    private ExecutionSegment running() {
        return segments.selectOne(Wrappers.<ExecutionSegment>query().isNull("ended_at").isNull("voided_at"));
    }

    private ExecutionSegment segment(long id) {
        return requireFound(segments.selectById(id), "找不到执行时段");
    }

    private UnplannedActivity activity(long id) {
        return requireFound(activities.selectById(id), "找不到计划外活动");
    }

    private PlanItem planItem(long id) {
        return requireFound(planItems.selectById(id), "找不到计划项");
    }

    private CurrentItem currentItem(long id) {
        return items.currentItem(id).orElseThrow(() -> items.exists(id)
            ? new BusinessException(CONFLICT, PLAN_ITEM_NOT_IN_CURRENT_PLAN, "该计划项已不在当前计划中")
            : missing("找不到计划项"));
    }

    private void changeExecutionStatus(PlanItem record, ExecutionStatus status, Instant now) {
        if (record.getStatus() != status) {
            requireUpdated(items.updateStatus(record.getId(), status, now));
        }
    }

    private long insertSegment(Long planId, Long activityId, LocalDate date, SegmentRange range,
        Long deadlineAt, Instant now) {
        long start = range.start().toEpochMilli();
        Long end = range.end() == null ? null : range.end().toEpochMilli();
        requireNoOverlap(segments.overlaps(start, end, null));
        ExecutionSegment segment = new ExecutionSegment();
        segment.setId(ids.nextId(segment).longValue());
        segment.setPlanItemId(planId);
        segment.setUnplannedActivityId(activityId);
        segment.setBusinessDate(date.toString());
        segment.setStartedAt(start);
        segment.setEndedAt(end);
        segment.setTimerDeadlineAt(deadlineAt != null && now.toEpochMilli() <= deadlineAt ? deadlineAt : null);
        if (end == null) {
            segment.setTimerPaused(false);
        }
        segment.setCreatedAt(now.toEpochMilli());
        segment.setUpdatedAt(now.toEpochMilli());
        segments.insert(segment);
        Long timerDeadlineAt = segment.getTimerDeadlineAt();
        if (timerDeadlineAt != null) {
            events.publishEvent(new ExecutionTimerStarted(segment.getId(), timerDeadlineAt));
        }
        return segment.getId();
    }

    private void stopForSwitch(String boundId, Instant now) {
        ExecutionSegment active = running();
        bindRunningTimer(active, boundId, SEGMENT_OVERLAP);
        if (active != null) {
            stop(active, now, true, now);
        }
    }

    private void stopOwnedTimer(long id, boolean planItem, String boundId, Instant now) {
        ExecutionSegment active = running();
        Long ownerId = active == null ? null : (planItem ? active.getPlanItemId() : active.getUnplannedActivityId());
        if (active != null && ObjectUtil.notEqual(ownerId, id)) {
            active = null;
        }
        bindRunningTimer(active, boundId, TIMER_RUNNING);
        if (active != null) {
            stop(active, now, false, now);
        }
    }

    private void bindRunningTimer(ExecutionSegment active, String boundId, ProblemCode whenMissing) {
        if (boundId == null && active != null) {
            throw timerConflict(whenMissing, active);
        }
        String activeId = active == null ? null : Long.toString(active.getId());
        if (boundId != null && !boundId.equals(activeId)) {
            throw timerConflict(RUNNING_TIMER_CHANGED, running());
        }
    }

    private void stop(ExecutionSegment segment, Instant end, boolean pause, Instant now) {
        checkEnd(Instant.ofEpochMilli(segment.getStartedAt()), end, now);
        long endAt = end.toEpochMilli();
        requireNoOverlap(segments.overlaps(segment.getStartedAt(), endAt, segment.getId()));
        segment.setEndedAt(endAt);
        segment.setTimerPaused(pause);
        segment.setTimerStoppedAt(now.toEpochMilli());
        segment.setUpdatedAt(now.toEpochMilli());
        requireUpdated(segments.updateById(segment));
    }

    private void changeSegmentVoid(ExecutionSegment segment, String source, Instant now) {
        segment.setVoidedAt(source == null ? null : now.toEpochMilli());
        segment.setVoidSource(source);
        segment.setUpdatedAt(now.toEpochMilli());
        requireUpdated(segments.updateById(segment));
    }

    private List<ExecutionSegment> restoreConflicts(List<ExecutionSegment> selected) {
        if (selected.isEmpty()) {
            return List.of();
        }
        long start = selected.stream().mapToLong(ExecutionSegment::getStartedAt).min().orElseThrow();
        Long end = selected.stream().anyMatch(s -> s.getEndedAt() == null) ? null
            : selected.stream().mapToLong(ExecutionSegment::getEndedAt).max().orElseThrow();
        ArrayList<ExecutionSegment> conflicts = new ArrayList<>(segments.overlaps(start, end, null).stream()
            .filter(c -> selected.stream().anyMatch(s -> rangesOverlap(c, s))).toList());
        for (int i = 1; i < selected.size(); i++) {
            ExecutionSegment c = selected.get(i);
            for (ExecutionSegment prev : selected.subList(0, i)) {
                if (rangesOverlap(c, prev)) {
                    conflicts.add(prev);
                    conflicts.add(c);
                }
            }
        }
        return conflicts;
    }

    private void requireNoOverlap(Collection<ExecutionSegment> conflicts) {
        if (!conflicts.isEmpty()) {
            List<SegmentConflict> details = conflictViews(conflicts);
            throw new BusinessException(CONFLICT, SEGMENT_OVERLAP, "提交的时段与有效执行时段重叠",
                problem -> problem.setSegmentConflicts(details));
        }
    }

    private List<SegmentConflict> conflictViews(Collection<ExecutionSegment> records) {
        return segmentViews(records).stream().map(v -> new SegmentConflict(v.segmentId(), v.state(),
            v.ownerType(), v.ownerId(), v.ownerName(), v.businessDate(), v.startedAt(), v.endedAt()))
            .distinct()
            .sorted(Comparator.comparing((SegmentConflict c) -> c.state() != SegmentState.RUNNING)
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
            : activities.selectByIds(activityIds).stream()
                .collect(Collectors.toMap(UnplannedActivity::getId, Function.identity()));
        return records.stream().map(r -> {
            Long planId = r.getPlanItemId();
            if (planId != null) {
                return segmentView(r, titles.getOrDefault(planId, "生活计划项"), ownerDates.get(planId));
            }
            UnplannedActivity owner = owners.get(r.getUnplannedActivityId());
            return segmentView(r, owner.getName(), LocalDate.parse(owner.getBusinessDate()));
        }).toList();
    }

    private BusinessException timerConflict(ProblemCode code, ExecutionSegment timer) {
        List<SegmentConflict> details = timer == null ? List.of() : conflictViews(List.of(timer));
        return new BusinessException(CONFLICT, code, "请核对当前运行中的计时",
            problem -> problem.setSegmentConflicts(details));
    }

    private ExecutionSegmentVO segmentView(ExecutionSegment segment) {
        return segmentViews(List.of(segment)).getFirst();
    }

    private void requireNoReviewPass(UnplannedActivity record) {
        boolean carried = record.getReviewSequenceId() != null
            && reviewPasses.activities(Set.of(record.getId())).containsKey(record.getId());
        if (carried) {
            throw new BusinessException(CONFLICT, ACTIVITY_HAS_REVIEW_PASS, "请先撤销达标，再修改复习关联或作废活动");
        }
    }

    private void requireReviewCompletionDateUnchanged(ExecutionSegment changed, Long newEnd) {
        Long planId = changed.getPlanItemId();
        Long activityId = changed.getUnplannedActivityId();
        ReviewRoundKey key;
        String ownerColumn;
        long ownerId;
        LocalDate ownerDate;
        if (planId != null) {
            CurrentItem planned = items.currentItem(planId).orElse(null);
            if (planned == null || planned.reviewSequenceId() == null) {
                return;
            }
            key = new ReviewRoundKey(planned.reviewSequenceId(), planned.reviewRound());
            ownerColumn = PLAN_ITEM_ID_COLUMN;
            ownerId = planId;
            ownerDate = planned.date();
        } else if (activityId != null) {
            UnplannedActivity unplanned = activity(activityId);
            key = reviewKey(unplanned);
            if (key == null) {
                return;
            }
            ownerColumn = ACTIVITY_ID_COLUMN;
            ownerId = activityId;
            ownerDate = LocalDate.parse(unplanned.getBusinessDate());
        } else {
            return;
        }
        RoundPass pass = reviewPasses.roundPass(key).orElse(null);
        if (pass == null || !presentAtConfirmation(changed, pass.confirmedAt())) {
            return;
        }
        if (!Objects.equals(pass.planItemId(), planId) || !Objects.equals(pass.activityId(), activityId)) {
            if (newEnd != null && newEnd > changed.getEndedAt()) {
                LocalDate after = days.currentDate(Instant.ofEpochMilli(newEnd));
                boolean afterCompletion = after.isAfter(pass.completionDate());
                boolean afterOld = after.isAfter(days.currentDate(Instant.ofEpochMilli(changed.getEndedAt())));
                if (afterCompletion && afterOld) {
                    throw new BusinessException(CONFLICT, ACTIVITY_HAS_REVIEW_PASS, "请先撤销达标，再修改实际复习完成日期");
                }
            }
            return;
        }
        List<ExecutionSegment> ownerSegs = ownerSegments(ownerColumn, ownerId);
        List<ExecutionSegment> ended = ownerSegs.stream()
            .filter(s -> s.getVoidedAt() == null && s.getEndedAt() != null)
            .filter(s -> presentAtConfirmation(s, pass.confirmedAt())).toList();
        Long before = ended.stream().map(ExecutionSegment::getEndedAt).max(Long::compare).orElse(null);
        Long after = Stream.concat(ended.stream().filter(s -> !s.getId().equals(changed.getId()))
            .map(ExecutionSegment::getEndedAt), Stream.ofNullable(newEnd)).max(Long::compare).orElse(null);
        if (Objects.equals(before, after)) {
            return;
        }
        LocalDate beforeDate = before == null ? ownerDate : days.currentDate(Instant.ofEpochMilli(before));
        LocalDate afterDate = after == null ? ownerDate : days.currentDate(Instant.ofEpochMilli(after));
        if (!beforeDate.equals(afterDate) && !pass.completionDate().equals(afterDate)) {
            throw new BusinessException(CONFLICT, ACTIVITY_HAS_REVIEW_PASS, "请先撤销达标，再修改实际复习完成日期");
        }
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, LocalDate today) {
        ReviewRoundKey key = reviewKey(activity);
        LocalDate date = LocalDate.parse(activity.getBusinessDate());
        Map<ReviewRoundKey, RoundDetails> reviewByKey = key == null ? Map.of() : reviewRounds.rounds(Set.of(key), date);
        CarrierPass carried =
            key == null ? null : reviewPasses.activities(Set.of(activity.getId())).get(activity.getId());
        return activityView(activity, date.equals(today) || activity.getScheduleStartAt() != null,
            schedule.tagRef(Long.toString(activity.getActivityTagId())),
            ownerSegments(ACTIVITY_ID_COLUMN, activity.getId()),
            activity.getTaskId() == null ? Map.of() : taskQueries.historicalPlanFacts(Set.of(activity.getTaskId())),
            reviewByKey, dispositionView(activity.getDispositionKind(), activity.getNotBeforeDate()), carried);
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, boolean allowNewTimer,
        ActivityTagRefVO tag, List<ExecutionSegment> records, Map<Long, PlanTaskFacts> linkedTasks,
        Map<ReviewRoundKey, RoundDetails> reviewByKey, DispositionVO disposition, CarrierPass carried) {
        LocalDate date = LocalDate.parse(activity.getBusinessDate());
        boolean voided = activity.getVoidedAt() != null;
        TimeRange scheduleTimeRange = activity.getScheduleStartAt() != null
            ? new TimeRange(offset(activity.getScheduleStartAt()), offset(activity.getScheduleEndAt())) : null;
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
            if (records.stream().anyMatch(s -> s.getEndedAt() == null && s.getVoidedAt() == null)) {
                allowed.add(UnplannedActivityAction.STOP_TIMER);
                blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.VOID,
                    UnplannedActivityBlockReason.TIMER_RUNNING));
            } else {
                if (allowNewTimer && activity.getExecutionResult() == null) {
                    executionDependencies = linked != null && review == null ? linked.unmetPredecessors() : List.of();
                    UnplannedActivityBlockReason startBlock = linked != null && linked.deleted()
                        ? UnplannedActivityBlockReason.TASK_DELETED
                        : executionDependencies.isEmpty() ? null
                            : UnplannedActivityBlockReason.EXECUTION_DEPENDENCY_UNMET;
                    if (startBlock == null) {
                        allowed.add(UnplannedActivityAction.START_TIMER);
                    } else {
                        blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.START_TIMER,
                            startBlock));
                    }
                }
                allowed.add(UnplannedActivityAction.VOID);
            }
            if (linked != null && linked.completable()) {
                allowed.add(UnplannedActivityAction.COMPLETE_TASK);
            }
            if (activity.getTaskId() == null) {
                blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.EDIT_DISPOSITION,
                    UnplannedActivityBlockReason.NOT_LINKED_TO_TASK));
            } else {
                allowed.add(UnplannedActivityAction.EDIT_DISPOSITION);
            }
        }
        TaskRefVO task = linked == null ? null : new TaskRefVO(activity.getTaskId().toString(), linked.name(),
            linked.goalPath());
        RoundDetails round = review == null ? null : reviewByKey.get(review);
        if (!voided && round != null && round.activeCurrent()) {
            allowed.add(UnplannedActivityAction.CONFIRM_REVIEW_PASS);
        }
        if (carried != null) {
            allowed.remove(UnplannedActivityAction.DELETE);
            allowed.remove(UnplannedActivityAction.VOID);
            blocked.removeIf(b -> b.action() == UnplannedActivityAction.VOID);
            blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.VOID,
                UnplannedActivityBlockReason.CARRIES_REVIEW_PASS));
            if (carried == CarrierPass.CAN_UNDO) {
                allowed.add(UnplannedActivityAction.UNDO_REVIEW_PASS);
            } else if (carried == CarrierPass.LATER_PASSED) {
                blocked.add(new UnplannedActivityBlockedActionVO(UnplannedActivityAction.UNDO_REVIEW_PASS,
                    UnplannedActivityBlockReason.LATER_ROUND_PASSED));
            }
        }
        return new UnplannedActivityVO(tag, actualSeconds(records), allowed, blocked, date, disposition,
            executionDependencies, activity.getEstimatedProgress(), activity.getExecutionPosition(),
            activity.getIssue(), activity.getName(), activity.getExecutionResult(),
            activity.getNote() == null ? null : new ExecutionNoteVO(activity.getNote(), false),
            quickFeedbackFromActivity(activity), round == null ? null : round.view(), scheduleTimeRange,
            records.stream().map(s -> segmentView(s, activity.getName(), date)).toList(), task,
            Long.toString(activity.getId()),
            voided || activity.getExecutionResult() != null ? null : timerPaused(records), 0L, voided);
    }

    private Long enabledTag(String id) {
        try {
            ActivityTagVO tag = schedule.tag(id);
            if (tag.disabledAt() == null && !SLEEP_CODE.equals(tag.builtinCode())) {
                return Long.valueOf(tag.activityTagId());
            }
        } catch (NumberFormatException ignored) {
            throw BusinessException.legacyUnprocessableContent(ACTIVITY_TAG_UNAVAILABLE, "请选择已启用的活动标签");
        } catch (BusinessException unavailable) {
            if (unavailable.problem().getCode() != NOT_FOUND) {
                throw unavailable;
            }
        }
        throw BusinessException.legacyUnprocessableContent(ACTIVITY_TAG_UNAVAILABLE, "请选择已启用的活动标签");
    }

    private Instant resolve(LocalDateTimeDTO value, ZoneId zone) {
        return days.resolve(value.local(), value.offsetMinutes().orElse(null), zone);
    }

    private SegmentRange resolve(TimeRangeDTO request, Day day, Instant now) {
        return validateRange(resolve(request.start(), day.zone()), resolve(request.end(), day.zone()), day, now);
    }

    private static List<QuickFeedbackVO> activityFeedback(UnplannedActivity record) {
        requireActive(record.getVoidedAt());
        if (record.getScheduleStartAt() != null) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "作息卡不支持快捷反馈");
        }
        return quickFeedbackFromActivity(record);
    }

    private static void validateFeedbackFields(QuickFeedbackKind kind, boolean minutes, boolean date) {
        boolean invalidMinutes = minutes && kind != QuickFeedbackKind.TIME_LONG;
        boolean invalidDate = date && kind != QuickFeedbackKind.NOT_NOW;
        if (invalidMinutes || invalidDate) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "附加信息不适用于此快捷反馈");
        }
    }

    private static QuickFeedbackVO requireFeedback(List<QuickFeedbackVO> feedback, QuickFeedbackKind kind) {
        return feedback.stream().filter(r -> r.kind() == kind).findFirst()
            .orElseThrow(() -> missing("找不到快捷反馈"));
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

    private static boolean rangesOverlap(ExecutionSegment left, ExecutionSegment right) {
        return (right.getEndedAt() == null || left.getStartedAt() < right.getEndedAt())
            && (left.getEndedAt() == null || left.getEndedAt() > right.getStartedAt());
    }

    private static ExecutionSegmentVO segmentView(ExecutionSegment segment, String name, LocalDate ownerDate) {
        boolean planned = segment.getPlanItemId() != null;
        LocalDate actualDate = LocalDate.parse(segment.getBusinessDate());
        return new ExecutionSegmentVO(actualDate, actualDate.equals(ownerDate) ? null : ownerDate,
            offset(segment.getEndedAt()),
            Long.toString(planned ? segment.getPlanItemId() : segment.getUnplannedActivityId()), name,
            planned ? SegmentOwnerType.PLAN_ITEM : SegmentOwnerType.UNPLANNED_ACTIVITY,
            Long.toString(segment.getId()), offset(segment.getStartedAt()),
            segment.getEndedAt() == null ? SegmentState.RUNNING : SegmentState.ENDED, 0L,
            segment.getVoidSource() == null ? null : SegmentVoidSource.valueOf(segment.getVoidSource()),
            segment.getVoidedAt() != null);
    }

    private static Boolean timerPaused(List<ExecutionSegment> records) {
        return records.stream().filter(s -> s.getTimerPaused() != null)
            .max(Comparator.comparing(ExecutionSegment::getId))
            .filter(s -> s.getVoidedAt() == null && Boolean.TRUE.equals(s.getTimerPaused()))
            .map(s -> Boolean.TRUE).orElse(null);
    }

    private static boolean presentAtConfirmation(ExecutionSegment segment, long confirmedAt) {
        Long stoppedAt = segment.getTimerStoppedAt();
        Long voidedAt = segment.getVoidedAt();
        boolean ended = stoppedAt == null || stoppedAt <= confirmedAt;
        boolean active = voidedAt == null || voidedAt > confirmedAt;
        return segment.getCreatedAt() <= confirmedAt && ended && active;
    }

    private static DispositionVO dispositionView(DispositionKind kind, LocalDate notBeforeDate) {
        return kind == null ? null : new DispositionVO(kind, notBeforeDate);
    }

    private static DispositionVO dispositionView(DispositionDTO request) {
        return request == null ? null : dispositionView(request.kind(), request.notBeforeDate().orElse(null));
    }

    private static Integer actualSeconds(List<ExecutionSegment> records) {
        OptionalLong elapsed = records.stream().filter(s -> s.getVoidedAt() == null && s.getEndedAt() != null)
            .mapToLong(s -> s.getEndedAt() - s.getStartedAt()).reduce(Long::sum);
        return elapsed.isEmpty() ? null : Math.toIntExact(elapsed.getAsLong() / MILLIS_PER_SECOND);
    }

    private static <T> T requireFound(T value, String message) {
        if (value == null) {
            throw missing(message);
        }
        return value;
    }

    private static void requireUpdated(int affectedRows) {
        if (affectedRows != 1) {
            throw missing("记录已不存在");
        }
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

    private static BusinessException missing(String message) {
        return new BusinessException(HttpStatus.NOT_FOUND, NOT_FOUND, message);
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

    private static void ensureOpen(LocalDate date, LocalDate today) {
        if (date.isAfter(today)) {
            throw BusinessException.legacyUnprocessableContent(DATE_NOT_OPEN, "该业务日期尚未开始");
        }
    }

    private static Instant keepOriginalPrecision(Instant submitted, long originalMillis) {
        Instant original = Instant.ofEpochMilli(originalMillis);
        return submitted.equals(original.truncatedTo(ChronoUnit.MINUTES)) ? original : submitted;
    }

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

    record ExecutionTimerStarted(long segmentId, long deadlineAt) {
    }

    private record SegmentRange(Instant start, Instant end) {
    }

    private record DeletionImpact(UnplannedActivityDeletionPreviewVO preview, List<ExecutionSegment> segments) {
    }

    public record ReviewCarrierFacts(LocalDate date, Long taskId, Long sequenceId, Integer round, boolean voided) {
    }
}
