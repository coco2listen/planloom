package com.planloom.execution.service.impl;

import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.SegmentConflict;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.model.vo.TaskRefVO;
import com.planloom.dayplan.service.DayPlanItemLookupService.CurrentItem;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.execution.converter.QuickFeedbackConverter;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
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
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.model.enums.ActivityExecutionResult;
import com.planloom.execution.model.enums.ExecutionFact;
import com.planloom.execution.model.enums.DispositionKind;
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
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.execution.model.vo.UnplannedActivityBlockedActionVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.repetition.model.dto.ReviewRefDTO;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierPass;
import com.planloom.repetition.service.ReviewPassLookupService.RoundPass;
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
import java.util.function.Function;
import java.util.function.LongFunction;
import java.util.function.LongSupplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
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
import static com.planloom.execution.model.enums.ExecutionStatus.COMPLETED;
import static com.planloom.execution.model.enums.ExecutionStatus.INCOMPLETE;
import static com.planloom.execution.model.enums.ExecutionStatus.IN_PROGRESS;
import static com.planloom.execution.model.enums.ExecutionStatus.NOT_STARTED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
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
    private static final String SLEEP_CODE = "SLEEP";
    /** 计划项承载外键列。 */
    private static final String PLAN_ITEM_ID_COLUMN = "plan_item_id";
    /** 计划外活动承载外键列。 */
    private static final String ACTIVITY_ID_COLUMN = "unplanned_activity_id";
    /**
     * 执行时段单独作废时持久化的作废来源。
     */
    private static final String SELF_VOIDED = "SELF";
    /**
     * 时段随计划外活动作废时持久化的作废来源。
     */
    private static final String ACTIVITY_VOIDED = "ACTIVITY";

    private final BusinessDayService days;
    private final Clock clock;
    private final DayPlanItemLookupService items;
    private final ExecutionSegmentMapper segments;
    private final ExecutionDeadlineNotification notifications;
    private final IdentifierGenerator ids;
    private final PlanItemMapper planItems;
    private final ScheduleService schedule;
    private final UnplannedActivityMapper activities;
    private final TaskQueryService taskQueries;
    private final TaskCompletionService taskCompletion;
    private final ReviewRoundQueryService reviewRounds;
    private final ReviewPassLookupService reviewPasses;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void preserveDeletedTaskName(long id, String name) {
        activities.preserveTaskName(id, name);
    }

    @Override
    public PlanItemExecutionVO planItemExecution(long planItemId, String title, LocalDate ownerDate) {
        return planItemExecutions(Map.of(planItemId, title), ownerDate).get(planItemId);
    }

    @Override
    public Map<Long, PlanItemExecutionVO> planItemExecutions(Map<Long, String> titles, LocalDate ownerDate) {
        if (titles.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<ExecutionSegment>> grouped = segments.selectList(Wrappers.<ExecutionSegment>query()
            .apply("plan_item_id IN (SELECT value FROM json_each({0}))", titles.keySet().toString())
            .orderByAsc("started_at", "id")).stream()
            .collect(Collectors.groupingBy(ExecutionSegment::getPlanItemId));
        return planItems.selectList(Wrappers.<PlanItem>query()
            .apply("id IN (SELECT value FROM json_each({0}))", titles.keySet().toString())).stream()
            .collect(Collectors.toMap(PlanItem::getId, item -> executionView(item,
                grouped.getOrDefault(item.getId(), List.of()), titles.get(item.getId()), ownerDate)));
    }

    private PlanItemExecutionVO executionView(PlanItem item, List<ExecutionSegment> records,
        String title, LocalDate ownerDate) {
        List<ExecutionSegmentVO> views = records.stream().map(segment -> segmentView(segment, title, ownerDate))
            .toList();
        DispositionVO disposition = dispositionView(item.getDispositionKind(), item.getNotBeforeDate());
        return new PlanItemExecutionVO(actualSeconds(records), disposition, item.getEstimatedProgress(),
            item.getExecutionPosition(), item.getIssue(), noteView(item.getNote()),
            QuickFeedbackConverter.fromPlanItem(item), views,
            item.getStatus(), item.getStatus() == IN_PROGRESS ? timerPaused(records) : null, 0L);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void deleteVoidedPlanSegments(long planItemId) {
        segments.delete(Wrappers.<ExecutionSegment>query().eq(PLAN_ITEM_ID_COLUMN, planItemId).isNotNull("voided_at"));
    }

    @Override
    public List<ExecutionFact> facts(long planItemId) {
        PlanItem execution = planItems.selectById(planItemId);
        ArrayList<ExecutionFact> facts = new ArrayList<>();
        if (execution != null && execution.getStatus() != NOT_STARTED) {
            facts.add(ExecutionFact.STATUS);
        }
        if (hasActivePlanSegments(planItemId)) {
            facts.add(ExecutionFact.SEGMENT);
        }
        if (execution != null && execution.getNote() != null) {
            facts.add(ExecutionFact.NOTE);
        }
        if (execution != null && !QuickFeedbackConverter.fromPlanItem(execution).isEmpty()) {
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
        if (execution != null && execution.getDispositionKind() != null) {
            facts.add(ExecutionFact.DISPOSITION);
        }
        return List.copyOf(facts);
    }

    @Override
    public List<UnplannedActivityVO> unplannedActivities(LocalDate date, LocalDate currentDate) {
        return unplannedActivities(date, date.equals(currentDate), true);
    }

    @Override
    public List<UnplannedActivityVO> unplannedActivitiesForReview(LocalDate date) {
        return unplannedActivities(date, false, false);
    }

    private List<UnplannedActivityVO> unplannedActivities(
        LocalDate date, boolean allowNewTimer, boolean allowScheduleTimer) {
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
        Map<Long, CarrierPass> carried = reviewPasses.activities(records.stream()
            .filter(record -> record.getReviewSequenceId() != null).map(UnplannedActivity::getId)
            .collect(Collectors.toSet()));
        return records.stream()
            .map(activity -> activityView(activity, allowNewTimer || allowScheduleTimer && scheduleBacked(activity),
                tags.get(activity.getActivityTagId()),
                byActivity.getOrDefault(activity.getId(), List.of()), linkedTasks, reviewByKey,
                dispositionView(activity.getDispositionKind(), activity.getNotBeforeDate()),
                carried.get(activity.getId())))
            .toList();
    }

    @Override
    public Optional<ExecutionSegmentVO> runningTimer() {
        return Optional.ofNullable(running()).map(this::segmentView);
    }

    @Override
    public Optional<String> runningTimerRevision() {
        ExecutionSegment active = segments.selectOne(Wrappers.<ExecutionSegment>query()
            .select("id", "updated_at").isNull("ended_at").isNull("voided_at"));
        return Optional.ofNullable(active).map(segment -> segment.getId() + ":" + segment.getUpdatedAt());
    }

    @Override
    public List<ExecutionSegmentVO> executionSegmentsOn(LocalDate date) {
        List<ExecutionSegment> records = segments.selectList(Wrappers.<ExecutionSegment>query()
            .eq("business_date", date.toString()).orderByAsc("started_at", "id"));
        return segmentViews(records);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO ensureScheduleActivity(LocalDate date, CreateScheduleActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(id -> activityView(activity(id), today), () -> {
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
            record.setCreatedAt(now.toEpochMilli());
            record.setUpdatedAt(now.toEpochMilli());
            activities.insert(record);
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
            boolean sameTag = tag != null && tag.activityTagId().equals(tagId) && !SLEEP_CODE.equals(tag.builtinCode());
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
    public UnplannedActivityVO createUnplannedActivity(LocalDate date, CreateUnplannedActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(id -> activityView(activity(id), today), () -> {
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
            record.setCreatedAt(now.toEpochMilli());
            record.setUpdatedAt(now.toEpochMilli());
            activities.insert(record);
            if (request.timeRange() != null) {
                insertSegment(
                    null,
                    record.getId(),
                    date,
                    resolve(request.timeRange(), day, now),
                    null,
                    now);
            }
            return record.getId();
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO updateUnplannedActivity(long id, UpdateUnplannedActivityDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(resource -> activityView(activity(resource), today),
            () -> changeActivity(id, request, now));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO recordActivityResult(long id, RecordActivityResultDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(resource -> activityView(activity(resource), today), () -> {
            UnplannedActivity record = activity(id);
            if (request.result() == ActivityExecutionResult.COMPLETED && reviewKey(record) != null) {
                throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "请通过复习达标确认完成");
            }
            boolean canCompleteTask = request.result() == ActivityExecutionResult.COMPLETED
                && record.getTaskId() != null && reviewKey(record) == null;
            if (request.taskCompletion() != null && !canCompleteTask) {
                throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "该活动不支持同时完成任务");
            }
            finishActivity(record, request.result(), request.stopRunningSegmentId(),
                now);
            if (request.taskCompletion() != null) {
                taskCompletion.completeLinked(record.getTaskId(), request.taskCompletion(), now);
            }
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void completeReviewCarrier(boolean planItem, long id, String segmentId,
        Instant now) {
        if (planItem) {
            PlanItem record = planItem(id);
            stopPlanItemTimer(id, segmentId, now);
            changeExecutionStatus(record, COMPLETED, now);
        } else {
            finishActivity(activity(id), ActivityExecutionResult.COMPLETED, segmentId, now);
        }
    }

    private void finishActivity(UnplannedActivity record, ActivityExecutionResult result, String boundId,
        Instant now) {
        long id = record.getId();
        requireActive(record.getVoidedAt());
        ExecutionSegment active = running();
        if (active != null && ObjectUtil.notEqual(active.getUnplannedActivityId(), id)) {
            active = null;
        }
        bindRunningTimer(active, boundId, TIMER_RUNNING);
        if (active != null) {
            stop(active, now, false, now);
        }
        changeActivityResult(record, result, now);
    }

    private void changeActivityResult(UnplannedActivity record, ActivityExecutionResult result, Instant now) {
        if (record.getExecutionResult() != result) {
            record.setExecutionResult(result);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(activities.updateById(record));
        }
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO updateUnplannedActivityDisposition(long id,
        UpdateDispositionDTO request) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        UpdateUnplannedActivityDTO updates = UpdateUnplannedActivityDTO.builder()
            .baseVersion(request.baseVersion()).disposition(request.disposition()).build();
        return activityView(activity(changeActivity(id, updates, now)), today);
    }

    private long changeActivity(long id, UpdateUnplannedActivityDTO request, Instant now) {
        UnplannedActivity record = activity(id);
        requireActive(record.getVoidedAt());
        requireScheduleActivityFields(record, request);
        boolean dispositionSubmitted = request.disposition().isPresent();
        boolean taskSubmitted = request.taskId().isPresent();
        if (request.name() == null && request.activityTagId() == null && !taskSubmitted
            && !request.review().isPresent() && !request.note().isPresent() && !dispositionSubmitted) {
            throw invalid("name", "至少提交一个可修改字段");
        }

        String name = request.name() == null ? record.getName() : activityName(request.name());
        Long tag = request.activityTagId() == null ? record.getActivityTagId() : enabledTag(request.activityTagId());
        Long taskId = taskSubmitted ? linkedTaskId(request.taskId().orElse(null)) : record.getTaskId();
        DispositionVO active = dispositionView(record.getDispositionKind(), record.getNotBeforeDate());
        DispositionVO proposed = dispositionSubmitted ? dispositionView(request.disposition().orElse(null)) : active;
        boolean taskOrDispositionSubmitted = dispositionSubmitted || taskSubmitted;
        if (taskId == null && proposed != null && taskOrDispositionSubmitted) {
            throw new BusinessException(CONFLICT, DISPOSITION_REQUIRES_TASK, "关联任务后才能记录处置意愿");
        }
        ReviewRoundKey previousReview = reviewKey(record);
        ReviewRoundKey review =
            request.review().isPresent() ? reviewKey(request.review().orElse(null)) : previousReview;
        String note = request.note().orElse(record.getNote());
        boolean referenceChanged =
            !Objects.equals(previousReview, review) || !Objects.equals(record.getTaskId(), taskId);
        if (referenceChanged) {
            requireNoReviewPass(record);
            validateActivityReview(taskId, review, LocalDate.parse(record.getBusinessDate()));
            requireRunningActivityTaskCanStart(id, taskId, review);
        }
        if (referenceChanged || !Objects.equals(active, proposed) || !Objects.equals(record.getName(), name)
            || !Objects.equals(record.getActivityTagId(), tag) || !Objects.equals(record.getNote(), note)) {
            record.setDispositionKind(proposed == null ? null : proposed.kind());
            record.setNotBeforeDate(proposed == null ? null : proposed.notBeforeDate());
            record.setName(name);
            record.setActivityTagId(tag);
            record.setTaskId(taskId);
            setActivityReview(record, review);
            record.setNote(note);
            record.setUpdatedAt(now.toEpochMilli());
            requireUpdated(activities.updateById(record));
        }
        return id;
    }

    private static void requireScheduleActivityFields(UnplannedActivity record, UpdateUnplannedActivityDTO request) {
        if (!scheduleBacked(record)) {
            return;
        }
        boolean identity = request.name() != null || request.activityTagId() != null || request.taskId().isPresent();
        boolean review = request.review().isPresent() || request.disposition().isPresent();
        if (identity || review) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "作息卡只支持修改备注");
        }
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO setActivityVoided(long id, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        LocalDate today = days.currentDate(now);
        return write(resource -> activityView(activity(resource), today), () -> {
            UnplannedActivity record = activity(id);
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
            requireUpdated(activities.updateById(record));
            for (ExecutionSegment segment : selected) {
                changeSegmentVoid(segment, voided ? ACTIVITY_VOIDED : null, now);
            }
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public UnplannedActivityVO clearActivityNote(long id) {
        Instant now = now();
        UnplannedActivity record = activity(id);
        requireActive(record.getVoidedAt());
        clearActivityNote(record, now);
        return activityView(record, days.currentDate(now));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemExecution(long id, UpdatePlanItemExecutionDTO request, Instant now) {
        write(resource -> resource,
            () -> changePlanItemExecution(id, request, now));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemDisposition(long id, UpdateDispositionDTO request, Instant now) {
        UpdatePlanItemExecutionDTO updates = UpdatePlanItemExecutionDTO.builder()
            .baseVersion(request.baseVersion()).disposition(request.disposition()).build();
        changePlanItemExecution(id, updates, now);
    }

    private long changePlanItemExecution(long id, UpdatePlanItemExecutionDTO request, Instant now) {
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
            requireUpdated(planItems.update(Wrappers.<PlanItem>lambdaUpdate().eq(PlanItem::getId, id)
                .set(PlanItem::getNote, note)
                .set(PlanItem::getDispositionKind, proposed == null ? null : proposed.kind())
                .set(PlanItem::getNotBeforeDate, proposed == null ? null : proposed.notBeforeDate())
                .set(PlanItem::getUpdatedAt, now.toEpochMilli())));
        }
        return id;
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updatePlanItemStatus(long id, UpdateExecutionStatusDTO request) {
        Instant now = now();
        write(resource -> resource, () -> {
            CurrentItem item = currentItem(id);
            PlanItem record = planItem(id);
            if (request.status() == NOT_STARTED && hasActivePlanSegments(id)) {
                throw new BusinessException(CONFLICT, EXECUTION_STATUS_INCONSISTENT, "已有有效的执行时段");
            }
            if (request.status() == IN_PROGRESS && record.getStatus() != IN_PROGRESS) {
                requireTaskCanStart(item.taskId(), item.kind() == PlanItemKind.TASK);
            }
            stopPlanItemTimer(id, request.stopRunningSegmentId(), now);
            changeExecutionStatus(record, request.status(), now);
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public long completeLinkedTaskItem(long id, CompletePlanItemWithTaskDTO request, Instant now) {
        CurrentItem item = currentItem(id);
        if (item.kind() != PlanItemKind.TASK || item.taskId() == null) {
            throw BusinessException.legacyUnprocessableContent(NOT_LINKED_TO_TASK, "该计划项不支持确认关联任务完成");
        }
        PlanItem record = planItem(id);
        stopPlanItemTimer(id, request.stopRunningSegmentId(), now);
        changeExecutionStatus(record, COMPLETED, now);
        return item.taskId();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void clearPlanItemNote(long id) {
        currentItem(id);
        deletePlanItemNote(id, 0L);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO createQuickFeedback(long id, CreateQuickFeedbackDTO request) {
        Instant now = now();
        CurrentItem item = currentItem(id);
        ensureOpen(item.date(), days.currentDate(now));
        if (item.kind() == PlanItemKind.LIFE) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "快捷反馈适用于任务和复习计划项");
        }
        return createFeedback(planItems, id, true, QuickFeedbackConverter.fromPlanItem(planItem(id)), request, now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO createActivityQuickFeedback(long id, CreateQuickFeedbackDTO request) {
        Instant now = now();
        UnplannedActivity record = activity(id);
        ensureOpen(LocalDate.parse(record.getBusinessDate()), days.currentDate(now));
        return createFeedback(activities, id, false, activityFeedback(record), request, now);
    }

    private static <T> QuickFeedbackVO createFeedback(BaseMapper<T> mapper, long id, boolean planned,
        List<QuickFeedbackVO> active,
        CreateQuickFeedbackDTO request, Instant now) {
        QuickFeedbackKind kind = request.kind();
        validateFeedbackFields(kind, request.reasonableMinutes() != null, request.reconsiderDate() != null);
        QuickFeedbackVO previous = active.stream().filter(row -> row.kind() == opposite(kind)).findFirst().orElse(null);
        String previousId = previous == null ? null : previous.quickFeedbackId();
        if (request.replaces() != null && !Objects.equals(previousId, request.replaces().quickFeedbackId())) {
            throw BusinessException.legacyUnprocessableContent(REFERENCE_INVALID, "要替换的快捷反馈与本次操作不匹配");
        }
        if (previous != null && request.replaces() == null) {
            throw new BusinessException(CONFLICT, QUICK_FEEDBACK_EXCLUSIVE, "请确认替换互斥的快捷反馈",
                problem -> problem.setConflictingQuickFeedback(previous));
        }
        saveFeedback(mapper, id, kind, true, request.reasonableMinutes(), request.reconsiderDate(), now);
        return QuickFeedbackConverter.view(kind, planned ? Long.toString(id) : null,
            planned ? null : Long.toString(id), request.reasonableMinutes(), request.reconsiderDate());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO updateQuickFeedback(long id, QuickFeedbackKind kind, UpdateQuickFeedbackDTO request) {
        QuickFeedbackVO record = requireFeedback(QuickFeedbackConverter.fromPlanItem(planItem(id)), kind);
        return updateFeedback(planItems, id, record, request, now());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO updateActivityQuickFeedback(long id, QuickFeedbackKind kind,
        UpdateQuickFeedbackDTO request) {
        QuickFeedbackVO record = requireFeedback(activityFeedback(activity(id)), kind);
        return updateFeedback(activities, id, record, request, now());
    }

    private static <T> QuickFeedbackVO updateFeedback(BaseMapper<T> mapper, long id, QuickFeedbackVO record,
        UpdateQuickFeedbackDTO request, Instant now) {
        boolean minutes = request.reasonableMinutes().isPresent();
        boolean date = request.reconsiderDate().isPresent();
        if (!minutes && !date) {
            throw invalid("reasonableMinutes", "至少提交一个可修改字段");
        }
        validateFeedbackFields(record.kind(), minutes, date);
        Integer newMinutes = request.reasonableMinutes().orElse(record.reasonableMinutes());
        LocalDate newDate = request.reconsiderDate().orElse(record.reconsiderDate());
        saveFeedback(mapper, id, record.kind(), true, newMinutes, newDate, now);
        return QuickFeedbackConverter.view(record.kind(), record.planItemId(), record.unplannedActivityId(),
            newMinutes, newDate);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public QuickFeedbackVO clearQuickFeedback(long id, QuickFeedbackKind kind) {
        QuickFeedbackVO record = requireFeedback(QuickFeedbackConverter.fromPlanItem(planItem(id)), kind);
        saveFeedback(planItems, id, kind, false, null, null, now());
        return new QuickFeedbackVO(kind, record.planItemId(), record.quickFeedbackId(), null, null, 0L, true, null);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void clearActivityQuickFeedback(long id, QuickFeedbackKind kind) {
        requireFeedback(activityFeedback(activity(id)), kind);
        saveFeedback(activities, id, kind, false, null, null, now());
    }

    private static List<QuickFeedbackVO> activityFeedback(UnplannedActivity record) {
        requireActive(record.getVoidedAt());
        if (scheduleBacked(record)) {
            throw BusinessException.legacyUnprocessableContent(FIELD_NOT_APPLICABLE, "作息卡不支持快捷反馈");
        }
        return QuickFeedbackConverter.fromActivity(record);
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

    private static <T> void saveFeedback(BaseMapper<T> mapper, long id, QuickFeedbackKind kind, boolean active,
        Integer minutes, LocalDate date, Instant now) {
        UpdateWrapper<T> update = Wrappers.<T>update().eq("id", id).set("updated_at", now.toEpochMilli());
        UpdateWrapper<T> fields = switch (kind) {
            case TIME_SHORT, TIME_LONG -> update
                .set("time_short", active && kind == QuickFeedbackKind.TIME_SHORT)
                .set("time_long", active && kind == QuickFeedbackKind.TIME_LONG)
                .set("reasonable_minutes", minutes);
            case NOT_NOW -> update.set("not_now", active).set("reconsider_date", date);
        };
        requireUpdated(mapper.update(fields));
    }

    private static QuickFeedbackVO requireFeedback(List<QuickFeedbackVO> feedback, QuickFeedbackKind kind) {
        return feedback.stream().filter(row -> row.kind() == kind).findFirst()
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

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO startPlanItemTimer(long id, StartPlanItemTimerDTO request) {
        Instant now = now();
        return writeSegment(() -> {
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
            long segmentId = insertSegment(id, null, actualDate, new SegmentRange(now, null),
                item.endAt(), now);
            changeExecutionStatus(record, IN_PROGRESS, now);
            return segmentId;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO startActivityTimer(long id, StartUnplannedActivityTimerDTO request) {
        Instant now = now();
        return writeSegment(() -> {
            UnplannedActivity record = activity(id);
            requireActive(record.getVoidedAt());
            LocalDate date = LocalDate.parse(record.getBusinessDate());
            LocalDate actualDate = days.currentDate(now);
            if (!scheduleBacked(record)) {
                requireCurrentDate(date, now);
            }
            if (record.getExecutionResult() != null) {
                throw new BusinessException(CONFLICT, EXECUTION_NOT_RESUMED, "该活动已记录本次结果");
            }
            requireTaskCanStart(record.getTaskId(), reviewKey(record) == null);
            stopForSwitch(request.stopRunningSegmentId(), now);
            days.fix(actualDate);
            return insertSegment(null, id, actualDate, new SegmentRange(now, null),
                record.getScheduleEndAt(), now);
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
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO stopTimer(long id, StopTimerDTO request) {
        Instant now = now();
        return writeSegment(() -> {
            ExecutionSegment record = segment(id);
            if (record.getEndedAt() != null || record.getVoidedAt() != null) {
                throw timerConflict(RUNNING_TIMER_CHANGED, running());
            }
            Instant end = request.endedAt() == null ? now : resolve(request.endedAt(),
                days.day(LocalDate.parse(record.getBusinessDate())).zone());
            stop(record, end, Boolean.TRUE.equals(request.pause()), now);
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO createPlanItemSegment(long id, CreatePlanItemSegmentDTO request) {
        Instant now = now();
        return writeSegment(() -> {
            CurrentItem item = currentItem(id);
            SegmentRange range = resolve(request.timeRange(), days.day(item.date()), now);
            PlanItem execution = planItem(id);
            long segmentId = insertSegment(id, null, item.date(), range, null, now);
            startExecutionIfNeeded(execution, now);
            return segmentId;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO createActivitySegment(long id, CreateUnplannedActivitySegmentDTO request) {
        Instant now = now();
        return writeSegment(() -> {
            UnplannedActivity record = activity(id);
            requireActive(record.getVoidedAt());
            LocalDate date = LocalDate.parse(record.getBusinessDate());
            return insertSegment(null, id, date,
                resolve(request.timeRange(), days.day(date), now),
                null, now);
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO updateSegment(long id, UpdateExecutionSegmentDTO request) {
        Instant now = now();
        return writeSegment(() -> {
            ExecutionSegment record = segment(id);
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
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ExecutionSegmentVO setSegmentVoided(long id, VersionedActionDTO request, boolean voided) {
        Instant now = now();
        return writeSegment(() -> {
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
                startExecutionIfNeeded(planItem(record.getPlanItemId()), now);
            }
            return id;
        });
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteSegment(long id, long baseVersion) {
        ExecutionSegment segment = segments.selectById(id);
        if (segment == null) {
            throw missing("找不到执行时段");
        }
        if (segment.getEndedAt() == null) {
            throw timerConflict(TIMER_RUNNING, segment);
        }
        if (segment.getVoidedAt() == null) {
            requireReviewCompletionDateUnchanged(segment, null);
        }
        deleteSegmentFacts(segment);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deletePlanItemNote(long id, long baseVersion) {
        Instant now = now();
        PlanItem record = planItem(id);
        requireNote(record.getNote());
        requireUpdated(planItems.update(Wrappers.<PlanItem>lambdaUpdate().eq(PlanItem::getId, id)
            .set(PlanItem::getNote, null)
            .set(PlanItem::getUpdatedAt, now.toEpochMilli())));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteActivityNote(long id, long baseVersion) {
        clearActivityNote(activity(id), now());
    }

    private void clearActivityNote(UnplannedActivity record, Instant now) {
        requireNote(record.getNote());
        record.setNote(null);
        record.setUpdatedAt(now.toEpochMilli());
        requireUpdated(activities.updateById(record));
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void deleteSegmentFacts(ExecutionSegment segment) {
        long id = segment.getId();
        segments.deleteById(id);
    }

    private <T> T write(LongFunction<T> readBack, LongSupplier mutation) {
        return readBack.apply(mutation.getAsLong());
    }

    private ExecutionSegmentVO writeSegment(LongSupplier mutation) {
        return write(id -> segmentView(segment(id)), mutation);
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

    private ExecutionSegment segment(long id) {
        ExecutionSegment segment = segments.selectById(id);
        if (segment == null) {
            throw missing("找不到执行时段");
        }
        return segment;
    }

    @Override
    public ReviewCarrierFacts reviewCarrier(long activityId) {
        UnplannedActivity record = activity(activityId);
        return new ReviewCarrierFacts(LocalDate.parse(record.getBusinessDate()), record.getTaskId(),
            record.getReviewSequenceId(), record.getReviewRound(), record.getVoidedAt() != null);
    }

    private UnplannedActivity activity(long id) {
        UnplannedActivity activity = activities.selectById(id);
        if (activity == null) {
            throw missing("找不到计划外活动");
        }
        return activity;
    }

    private CurrentItem currentItem(long id) {
        return items.currentItem(id).orElseThrow(() -> items.exists(id)
            ? new BusinessException(CONFLICT, PLAN_ITEM_NOT_IN_CURRENT_PLAN, "该计划项已不在当前计划中")
            : missing("找不到计划项"));
    }

    private PlanItem planItem(long id) {
        PlanItem record = planItems.selectById(id);
        if (record == null) {
            throw missing("找不到计划项");
        }
        return record;
    }

    private void changeExecutionStatus(PlanItem record, ExecutionStatus status, Instant now) {
        if (record.getStatus() != status) {
            requireUpdated(planItems.update(Wrappers.<PlanItem>lambdaUpdate().eq(PlanItem::getId, record.getId())
                .set(PlanItem::getStatus, status)
                .set(PlanItem::getUpdatedAt, now.toEpochMilli())));
        }
    }

    private void startExecutionIfNeeded(PlanItem record, Instant now) {
        if (record.getStatus() == NOT_STARTED) {
            changeExecutionStatus(record, IN_PROGRESS, now);
        }
    }

    private long insertSegment(Long planId, Long activityId, LocalDate date, SegmentRange range,
        Long deadlineAt, Instant now) {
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
        segment.setCreatedAt(now.toEpochMilli());
        segment.setUpdatedAt(now.toEpochMilli());
        segments.insert(segment);
        notifications.scheduleAfterCommit(segment);
        return segment.getId();
    }

    private void stopForSwitch(String boundId, Instant now) {
        ExecutionSegment active = running();
        bindRunningTimer(active, boundId, SEGMENT_OVERLAP);
        if (active != null) {
            stop(active, now, true, now);
        }
    }

    private void stopPlanItemTimer(long id, String boundId, Instant now) {
        ExecutionSegment active = running();
        if (active != null && ObjectUtil.notEqual(active.getPlanItemId(), id)) {
            active = null;
        }
        bindRunningTimer(active, boundId, TIMER_RUNNING);
        if (active != null) {
            stop(active, now, false, now);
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

    private void stop(ExecutionSegment segment, Instant end, boolean pause, Instant now) {
        checkEnd(Instant.ofEpochMilli(segment.getStartedAt()), end, now);
        long id = segment.getId();
        long endAt = end.toEpochMilli();
        requireNoOverlap(segments.overlaps(segment.getStartedAt(), endAt, id));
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
        Long end = selected.stream().anyMatch(segment -> segment.getEndedAt() == null) ? null
            : selected.stream().mapToLong(ExecutionSegment::getEndedAt).max().orElseThrow();
        ArrayList<ExecutionSegment> conflicts = new ArrayList<>(segments.overlaps(start, end, null).stream()
            .filter(candidate -> selected.stream().anyMatch(segment -> rangesOverlap(candidate, segment)))
            .toList());
        for (int index = 1; index < selected.size(); index++) {
            ExecutionSegment candidate = selected.get(index);
            for (ExecutionSegment previous : selected.subList(0, index)) {
                if (rangesOverlap(candidate, previous)) {
                    conflicts.add(previous);
                    conflicts.add(candidate);
                }
            }
        }
        return conflicts;
    }

    private static boolean rangesOverlap(ExecutionSegment left, ExecutionSegment right) {
        return (right.getEndedAt() == null || left.getStartedAt() < right.getEndedAt())
            && (left.getEndedAt() == null || left.getEndedAt() > right.getStartedAt());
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
            0L,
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

    private void requireReviewCompletionDateUnchanged(ExecutionSegment changed, Long newEnd) {
        Long planId = changed.getPlanItemId();
        Long activityId = changed.getUnplannedActivityId();
        CurrentItem planned = planId == null ? null : items.currentItem(planId).orElse(null);
        UnplannedActivity unplanned = activityId == null ? null : activity(activityId);
        ReviewRoundKey key = unplanned != null ? reviewKey(unplanned) : reviewKey(planned);
        if (key == null) {
            return;
        }
        RoundPass pass = reviewPasses.roundPass(key).orElse(null);
        if (pass == null || !presentAtConfirmation(changed, pass.confirmedAt())) {
            return;
        }
        if (!Objects.equals(pass.planItemId(), planId) || !Objects.equals(pass.activityId(), activityId)) {
            requireInvestmentWithinConfirmedRound(changed.getEndedAt(), newEnd, pass.completionDate());
            return;
        }
        List<ExecutionSegment> ownerSegments = planned != null ? planSegments(planId) : activitySegments(activityId);
        List<ExecutionSegment> ended = ownerSegments.stream()
            .filter(segment -> segment.getVoidedAt() == null && segment.getEndedAt() != null)
            .filter(segment -> presentAtConfirmation(segment, pass.confirmedAt())).toList();
        Long before = ended.stream().map(ExecutionSegment::getEndedAt).max(Long::compare).orElse(null);
        Long after = Stream.concat(ended.stream().filter(segment -> !segment.getId().equals(changed.getId()))
            .map(ExecutionSegment::getEndedAt), Stream.ofNullable(newEnd)).max(Long::compare).orElse(null);
        if (Objects.equals(before, after)) {
            return;
        }
        LocalDate ownerDate = planned != null ? planned.date() : LocalDate.parse(unplanned.getBusinessDate());
        LocalDate beforeDate = before == null ? ownerDate : days.currentDate(Instant.ofEpochMilli(before));
        LocalDate afterDate = after == null ? ownerDate : days.currentDate(Instant.ofEpochMilli(after));
        if (!beforeDate.equals(afterDate) && !pass.completionDate().equals(afterDate)) {
            throw reviewCompletionConflict();
        }
    }

    private static ReviewRoundKey reviewKey(CurrentItem planned) {
        return planned == null || planned.reviewSequenceId() == null ? null
            : new ReviewRoundKey(planned.reviewSequenceId(), planned.reviewRound());
    }

    private static boolean presentAtConfirmation(ExecutionSegment segment, long confirmedAt) {
        Long stoppedAt = segment.getTimerStoppedAt();
        Long voidedAt = segment.getVoidedAt();
        boolean ended = stoppedAt == null || stoppedAt <= confirmedAt;
        boolean active = voidedAt == null || voidedAt > confirmedAt;
        return segment.getCreatedAt() <= confirmedAt && ended && active;
    }

    private void requireInvestmentWithinConfirmedRound(long oldEnd, Long newEnd, LocalDate completionDate) {
        if (newEnd != null && newEnd > oldEnd) {
            LocalDate after = days.currentDate(Instant.ofEpochMilli(newEnd));
            if (after.isAfter(completionDate) && after.isAfter(days.currentDate(Instant.ofEpochMilli(oldEnd)))) {
                throw reviewCompletionConflict();
            }
        }
    }

    private static BusinessException reviewCompletionConflict() {
        return new BusinessException(CONFLICT, ACTIVITY_HAS_REVIEW_PASS, "请先撤销达标，再修改实际复习完成日期");
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, LocalDate today) {
        ReviewRoundKey key = reviewKey(activity);
        LocalDate date = LocalDate.parse(activity.getBusinessDate());
        Map<ReviewRoundKey, RoundDetails> reviewByKey =
            key == null ? Map.of() : reviewRounds.rounds(Set.of(key), date);
        CarrierPass carried =
            key == null ? null : reviewPasses.activities(Set.of(activity.getId())).get(activity.getId());
        return activityView(activity, date.equals(today) || scheduleBacked(activity),
            schedule.tagRef(Long.toString(activity.getActivityTagId())),
            activitySegments(activity.getId()),
            activity.getTaskId() == null ? Map.of() : taskQueries.historicalPlanFacts(Set.of(activity.getTaskId())),
            reviewByKey, dispositionView(activity.getDispositionKind(), activity.getNotBeforeDate()),
            carried);
    }

    private UnplannedActivityVO activityView(UnplannedActivity activity, boolean allowNewTimer,
        ActivityTagRefVO tag, List<ExecutionSegment> records, Map<Long, PlanTaskFacts> linkedTasks,
        Map<ReviewRoundKey, RoundDetails> reviewByKey, DispositionVO disposition,
        CarrierPass carried) {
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
                if (allowNewTimer && activity.getExecutionResult() == null) {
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
        return new UnplannedActivityVO(tag, actualSeconds(records),
            allowed, blocked, date, disposition, executionDependencies,
            activity.getEstimatedProgress(), activity.getExecutionPosition(), activity.getIssue(), activity.getName(),
            activity.getExecutionResult(),
            noteView(activity.getNote()), QuickFeedbackConverter.fromActivity(activity),
            round == null ? null : round.view(),
            scheduleTimeRange,
            records.stream().map(segment -> segmentView(segment, activity.getName(), date)).toList(), task, id,
            voided || activity.getExecutionResult() != null ? null : timerPaused(records), 0L,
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

    private static DispositionVO dispositionView(DispositionKind kind, LocalDate notBeforeDate) {
        return kind == null ? null : new DispositionVO(kind, notBeforeDate);
    }

    private static DispositionVO dispositionView(DispositionDTO request) {
        return request == null ? null : dispositionView(request.kind(), request.notBeforeDate().orElse(null));
    }

    private static ExecutionNoteVO noteView(String note) {
        return note == null ? null : new ExecutionNoteVO(note, false);
    }

    private static Integer actualSeconds(List<ExecutionSegment> records) {
        OptionalLong elapsed = records.stream().filter(s -> s.getVoidedAt() == null && s.getEndedAt() != null)
            .mapToLong(s -> s.getEndedAt() - s.getStartedAt()).reduce(Long::sum);
        return elapsed.isEmpty() ? null : Math.toIntExact(elapsed.getAsLong() / 1000);
    }

    private static void requireUpdated(int affectedRows) {
        if (affectedRows != 1) {
            throw missing("记录已不存在");
        }
    }

    private Long enabledTag(String id) {
        try {
            ActivityTagVO tag = schedule.tag(id);
            if (tag.disabledAt() == null && !SLEEP_CODE.equals(tag.builtinCode())) {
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

    private static BusinessException missing(String message) {
        return new BusinessException(org.springframework.http.HttpStatus.NOT_FOUND, NOT_FOUND, message);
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
            throw missing("找不到执行备注");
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
     * 解析后的执行时段范围，计时中可没有结束时刻。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record SegmentRange(Instant start, Instant end) {
    }
}
