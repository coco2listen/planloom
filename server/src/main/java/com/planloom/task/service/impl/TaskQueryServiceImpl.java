package com.planloom.task.service.impl;

import com.planloom.audit.model.enums.HistoryEntityType;
import com.planloom.audit.service.EntityHistoryService;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.task.mapper.TaskMapper.DependencyRow;
import com.planloom.task.mapper.TaskMapper.ExecutionRow;
import com.planloom.task.mapper.TaskMapper.PlanPredecessorRow;
import com.planloom.task.mapper.TaskMapper.StatusChangeRow;
import com.planloom.task.mapper.TaskMapper.RecentExecutionRow;
import com.planloom.execution.converter.QuickFeedbackConverter;
import com.planloom.execution.model.vo.DispositionVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskExecutionDayVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskExecutionEntryVO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.execution.model.entity.QuickFeedback;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import com.planloom.task.model.enums.SchedulabilityStatus;
import com.planloom.task.model.vo.TaskDetailVO;
import com.planloom.task.model.vo.TaskBlockedActionVO;
import com.planloom.task.model.vo.TaskBlockedActionVO.Reason;
import com.planloom.task.model.vo.TaskDetailVO.PredecessorVO;
import com.planloom.task.model.vo.TaskDetailVO.SchedulabilityVO;
import com.planloom.task.model.vo.TaskDetailVO.SubtaskVO;
import com.planloom.task.model.vo.TaskDetailVO.SubtaskCountsVO;
import com.planloom.task.model.vo.TaskDetailVO.SuccessorVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskAttributionVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskInvestmentVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskReviewVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskStartedVO;
import com.planloom.task.model.vo.TaskDetailVO.UnmetReasonVO;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.dayplan.mapper.PlanVersionItemMapper;
import com.planloom.dayplan.model.entity.PlanVersionItem;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService.MilestoneRow;
import com.planloom.goal.service.GoalAttributionService.PhaseRow;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.vo.DueHintVO;
import com.planloom.goal.service.GoalAttributionService;
import com.planloom.goal.service.GoalAttributionService.References;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.mapper.AttributionCorrectionMapper;
import com.planloom.task.mapper.TaskCatalogMapper;
import com.planloom.task.mapper.TaskGoalLinkMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.mapper.TaskMapper.HierarchyRow;
import com.planloom.task.mapper.TaskMapper.LifecycleTaskRow;
import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.entity.AttributionCorrection;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskCatalogRow;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.model.enums.NotSchedulableReason;
import com.planloom.task.model.enums.StartedFilter;
import com.planloom.task.model.enums.TaskAction;
import com.planloom.task.model.enums.TaskField;
import com.planloom.task.model.enums.TaskSort;
import com.planloom.task.model.enums.TaskStatus;
import com.planloom.task.model.vo.TaskListAttributionVO;
import com.planloom.task.model.vo.TaskListItemVO;
import com.planloom.task.model.vo.TaskPlanningScopeVO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.dto.TaskExecutionFactSearchDTO;
import com.planloom.task.model.vo.TaskExecutionFactVO;
import com.planloom.task.model.vo.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskUnmetPredecessorVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskCompletionParticipant;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.time.temporal.ChronoUnit;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 从同一读事务的批量事实组装并筛选平铺任务。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TaskQueryServiceImpl implements TaskQueryService {
    /** 任务详情展示的最近执行日期数。 */
    private static final int RECENT_EXECUTION_DAYS = 7;

    /** 业务日期范围包含今天在内连续七日。 */
    private static final int LAST_WEEK_OFFSET = 6;

    private final EntityHistoryService changeHistory;
    private final TaskMapper tasks;
    private final AttributionCorrectionMapper corrections;
    private final PlanVersionItemMapper planVersionItems;
    private final TaskCatalogMapper taskCatalog;
    private final TaskExecutionFacts executionFacts;
    private final TaskCompletionParticipant repetition;
    private final TaskGoalLinkMapper links;
    private final GoalAttributionService goalReferences;
    private final ScheduleService schedule;
    private final BusinessDayService businessDays;
    private final Clock clock;

    @Override
    public TaskVO view(long taskId, LocalDate today, boolean mcp) {
        return view(requirePath(taskId), today, mcp, !mcp && tasks.hasPendingChange(taskId));
    }

    private TaskVO view(List<Task> path, LocalDate today, boolean mcp, boolean hasPendingChange) {
        Task task = path.getFirst();
        long taskId = task.id();
        Task parent = path.size() > 1 ? path.get(1) : null;
        Task root = parent == null ? null : path.getLast();
        ActivityTagRefVO tag = task.activityTagId() == null ? null : schedule.tagRef(task.activityTagId().toString());
        List<TaskBlockedActionVO> restrictions = blockedActions(taskId, mcp, hasPendingChange);
        List<TaskAction> available = new ArrayList<>(actions(task, mcp));
        if (!mcp && restrictions.isEmpty()) {
            available.add(TaskAction.DELETE);
        }
        return new TaskVO(Long.toString(taskId), task.version(), task.name(), tag, task.description(),
            task.priority(), task.dueDate(), task.estimatedMinutes(), task.completionCriteria(),
            task.executionScope(), task.materials(), task.steps(), task.needsReview(), task.status(),
            instant(task.archivedAt()), instant(task.completedAt()), task.completedBusinessDate(),
            instant(tasks.statusChangedAt(taskId)), taskRef(parent), taskRef(root),
            dueHint(task.status(), task.dueDate(), today),
            TaskField.lockedAt(task.status()), List.copyOf(available), restrictions, task.waitingFor());
    }

    @Override
    public TaskDetailVO detail(long taskId, boolean mcp, List<PendingChangeVO> pendingChanges) {
        LocalDate today = businessDays.today();
        List<Task> path = requirePath(taskId);
        Task task = path.getFirst();
        SchedulingFacts scheduling = scheduling(path);
        List<Task> subtree = tasks.subtree(taskId);
        Map<Long, ExecutionRow> execution = executionFacts.totals(subtree.stream().map(Task::id).toList());
        List<SubtaskVO> subtasks = subtree.stream().filter(row -> Objects.equals(row.parentId(), taskId))
            .map(row -> new SubtaskVO(taskRef(row), row.status(), actualSeconds(execution.get(row.id())))).toList();
        ExecutionRow own = execution.get(taskId);
        LocalDate first = execution.values().stream().map(ExecutionRow::firstExecutedDate)
            .min(LocalDate::compareTo).orElse(null);
        Long subtreeMillis = execution.values().stream().map(ExecutionRow::durationMillis)
            .filter(Objects::nonNull).reduce(Long::sum).orElse(null);
        long done = subtasks.stream().filter(child -> child.status() == TaskStatus.COMPLETED).count();
        long total = subtasks.stream().filter(child -> child.status() != TaskStatus.CANCELLED).count();
        TaskVO view = view(path, today, mcp, !pendingChanges.isEmpty());
        TaskExecutionFacts.HistoryPage recent = executionFacts.page(task, null, RECENT_EXECUTION_DAYS);
        List<RecentExecutionRow> history = recent.rows();
        return new TaskDetailVO(view, new TaskStartedVO(first != null, first), subtasks,
            new SubtaskCountsVO(done, total),
            scheduling.predecessors(), scheduling.successors(), scheduling.attributions(), path.size() > 1,
            scheduling.schedulability(), new TaskInvestmentVO(task.estimatedMinutes(), actualSeconds(own),
                seconds(subtreeMillis)),
            new TaskReviewVO(task.needsReview(), task.status() == TaskStatus.COMPLETED,
                repetition.sequences(taskId, today, !mcp)),
            recentExecutionDays(history), recent.total(),
            historyCursor(taskId, recent.nextBefore()), pendingChanges,
            changeHistory.recent(HistoryEntityType.TASK, taskId));
    }

    @Override
    public TaskExecutionHistoryPageVO executionHistory(long taskId, String before, int limit) {
        Task task = tasks.selectById(taskId);
        if (task == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        LocalDate boundary = historyDate(taskId, before);
        TaskExecutionFacts.HistoryPage page = executionFacts.page(task, boundary, limit);
        return new TaskExecutionHistoryPageVO(recentExecutionDays(page.rows()), page.total(),
            historyCursor(taskId, page.nextBefore()));
    }

    @Override
    public TaskExecutionFactsPageVO searchExecutionFacts(long taskId, TaskExecutionFactSearchDTO query) {
        Task task = tasks.selectActiveById(taskId);
        if (task == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        TaskExecutionFacts.SearchPage page = executionFacts.search(task, query);
        List<TaskExecutionFactVO> items = page.rows().stream().map(row -> new TaskExecutionFactVO(
            row.businessDate(), row.kind(), Long.toString(row.id()), row.title(), row.executionStatus(),
            seconds(row.durationMillis()), executionSegments(row), row.executionPosition(), row.issue(),
            row.note(), row.noteVoided())).toList();
        return new TaskExecutionFactsPageVO(items, page.total(), page.nextCursor());
    }

    private static String historyCursor(long taskId, LocalDate date) {
        if (date == null) {
            return null;
        }
        String combined = historyPrefix(taskId) + date;
        return Base64.getUrlEncoder().withoutPadding().encodeToString(combined.getBytes(StandardCharsets.UTF_8));
    }

    private static LocalDate historyDate(long taskId, String cursor) {
        if (cursor == null) {
            return null;
        }
        try {
            String input = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
            String prefix = historyPrefix(taskId);
            if (input.startsWith(prefix)) {
                LocalDate date = LocalDate.parse(input.substring(prefix.length()));
                if (cursor.equals(historyCursor(taskId, date))) {
                    return date;
                }
            }
        } catch (IllegalArgumentException | DateTimeParseException error) {
            throw invalidHistoryCursor();
        }
        throw invalidHistoryCursor();
    }

    private static String historyPrefix(long taskId) {
        return "1:" + taskId + ":";
    }

    private static BusinessException invalidHistoryCursor() {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "执行历史游标无效",
            problem -> problem.setFieldErrors(List.of(new FieldError("before", "请使用该任务上次读取返回的游标"))));
    }

    private List<TaskExecutionDayVO> recentExecutionDays(List<RecentExecutionRow> history) {
        List<Long> planIds = history.stream().filter(row -> row.kind() == SegmentOwnerType.PLAN_ITEM)
            .map(RecentExecutionRow::id).toList();
        Map<Long, List<QuickFeedbackVO>> feedback = tasks.recentQuickFeedback(planIds.toString()).stream()
            .collect(Collectors.groupingBy(QuickFeedback::getPlanItemId,
                Collectors.mapping(QuickFeedbackConverter::toView, Collectors.toList())));
        return history.stream().collect(Collectors.groupingBy(RecentExecutionRow::businessDate,
            LinkedHashMap::new, Collectors.toList())).entrySet().stream()
            .map(day -> new TaskExecutionDayVO(day.getKey(), seconds(day.getValue().getFirst().dayMillis()),
                day.getValue().stream().map(row -> executionEntry(row, feedback)).toList()))
            .toList();
    }

    private static TaskExecutionEntryVO executionEntry(RecentExecutionRow row,
        Map<Long, List<QuickFeedbackVO>> feedback) {
        String id = Long.toString(row.id());
        ZoneId zone = ZoneId.of(row.zoneId());
        TimeRange planned = row.plannedStartAt() == null ? null
            : new TimeRange(at(row.plannedStartAt(), zone), at(row.plannedEndAt(), zone));
        return new TaskExecutionEntryVO(row.kind(), id, row.title(), planned, row.executionStatus(),
            seconds(row.durationMillis()), row.estimatedProgress(),
            executionSegments(row),
            row.kind() == SegmentOwnerType.PLAN_ITEM ? feedback.getOrDefault(row.id(), List.of()) : List.of(),
            row.executionPosition(), row.issue(),
            row.disposition() == null ? null : new DispositionVO(row.disposition(), row.notBeforeDate()),
            row.note(), row.reviewRound(),
            row.reviewPassConfirmedAt() == null ? null : Instant.ofEpochMilli(row.reviewPassConfirmedAt()));
    }

    private static List<ExecutionSegmentVO> executionSegments(RecentExecutionRow row) {
        String id = Long.toString(row.id());
        ZoneId zone = ZoneId.of(row.zoneId());
        return row.segments().stream()
            .map(segment -> new ExecutionSegmentVO(LocalDate.parse(segment.getBusinessDate()),
                row.businessDate().toString().equals(segment.getBusinessDate()) ? null : row.businessDate(),
                at(segment.getEndedAt(), zone), id,
                row.title(),
                row.kind(), Long.toString(segment.getId()), at(segment.getStartedAt(), zone),
                segment.getEndedAt() == null ? SegmentState.RUNNING : SegmentState.ENDED,
                segment.getVersion(), null, false))
            .toList();
    }

    private static OffsetDateTime at(Long millis, ZoneId zone) {
        return millis == null ? null : OffsetDateTime.ofInstant(Instant.ofEpochMilli(millis), zone);
    }

    private static Long seconds(Long millis) {
        return millis == null ? null : Duration.ofMillis(millis).toSeconds();
    }

    @Override
    public SchedulingFacts scheduling(long taskId) {
        return scheduling(requirePath(taskId));
    }

    private SchedulingFacts scheduling(List<Task> path) {
        Task task = path.getFirst();
        boolean blockedAncestor = path.stream().skip(1)
            .anyMatch(TaskQueryServiceImpl::blocksDescendant);
        HierarchyRow hierarchy = new HierarchyRow(task.id(), path.getLast().id(), blockedAncestor);
        List<TaskGoalLink> attributions = currentLinks(hierarchy.rootId());
        References refs = goalReferences.references(ids(attributions, TaskGoalLink::goalId),
            ids(attributions, TaskGoalLink::phaseId), ids(attributions, TaskGoalLink::milestoneId));
        List<DependencyRow> related = tasks.related(task.id(), false);
        List<PredecessorVO> predecessors =
            related.stream().filter(DependencyRow::predecessor).map(TaskQueryServiceImpl::predecessor).toList();
        return new SchedulingFacts(schedulability(task, hierarchy, attributions, refs, predecessors),
            attributions.stream().map(link -> detailAttribution(link, refs)).toList(), predecessors,
            related.stream().filter(row -> !row.predecessor())
                .map(row -> new SuccessorVO(ref(RefTargetType.TASK, row.id(), row.name()), row.status())).toList());
    }

    @Override
    public RouteTaskFacts routeTask(long taskId, boolean cancellation) {
        List<Task> path = requirePath(taskId);
        Task task = path.getFirst();
        Task root = path.getLast();
        Task parent = path.size() > 1 ? path.get(1) : null;
        List<TaskGoalLink> attributions = currentLinks(root.id());
        Map<Long, PreviewRefVO> goals = goalReferences.previewReferences(ids(attributions, TaskGoalLink::goalId));
        List<PreviewRefVO> affectedGoals = attributions.stream().map(link -> goals.get(link.goalId())).toList();
        List<PreviewRefVO> dependentTasks = cancellation ? tasks.related(taskId, false).stream()
            .filter(row -> !row.predecessor()).map(row -> ref(RefTargetType.TASK, row.id(), row.name())).toList()
            : List.of();
        List<PreviewRefVO> blockedDescendants = cancellation
            && path.stream().noneMatch(TaskQueryServiceImpl::blocksDescendant)
                ? tasks.todoDescendantsWithoutBlockedBranch(taskId).stream()
                    .map(row -> ref(RefTargetType.TASK, row.id(), row.name())).toList()
                : List.of();
        boolean cancellable = task.archivedAt() == null && TaskAction.CANCEL.transitionFrom(task.status()) != null;
        return new RouteTaskFacts(taskRef(task), taskRef(parent), task.version(), root.id(), root.version(),
            cancellable, task.executionScope(), task.completionCriteria(), affectedGoals, dependentTasks,
            blockedDescendants);
    }

    private List<TaskGoalLink> currentLinks(long rootId) {
        return links.selectList(Wrappers.<TaskGoalLink>query().eq("task_id", rootId).orderByAsc("id"));
    }

    private static boolean blocksDescendant(Task task) {
        return task.status() == TaskStatus.PAUSED || task.status() == TaskStatus.CANCELLED;
    }

    @Override
    public Map<Long, PlanTaskFacts> planFacts(Set<Long> taskIds) {
        return planFacts(taskIds, false);
    }

    @Override
    public Map<Long, PlanTaskFacts> historicalPlanFacts(Set<Long> taskIds) {
        return planFacts(taskIds, true);
    }

    private Map<Long, PlanTaskFacts> planFacts(Set<Long> taskIds, boolean includeDeleted) {
        if (taskIds.isEmpty()) {
            return Map.of();
        }
        List<Task> records = tasks.selectList(Wrappers.<Task>query()
            .isNull(!includeDeleted, "deleted_at")
            .apply("id IN (SELECT value FROM json_each({0}))", taskIds.toString()));
        AttributionFacts facts = attributionFacts(taskIds);
        Map<Long, List<PredecessorVO>> predecessors = directPredecessors(taskIds);
        Map<Long, Long> changes = tasks.planStatusChanges(taskIds.toString()).stream()
            .collect(Collectors.toMap(StatusChangeRow::taskId, StatusChangeRow::occurredAt));
        return records.stream().collect(Collectors.toMap(Task::id, task -> {
            if (task.deletedAt() != null) {
                return new PlanTaskFacts(task.name(), List.of(),
                    new SchedulabilityVO(SchedulabilityStatus.NOT_PARTICIPATING, List.of()),
                    null, List.of(), false, true);
            }
            HierarchyRow path = facts.hierarchy().get(task.id());
            List<TaskGoalLink> attributions = facts.links(path);
            return new PlanTaskFacts(task.name(), displayedPath(attributions, facts.references()),
                schedulability(task, path, attributions, facts.references(), List.of()),
                instant(task.completedAt() == null ? changes.get(task.id()) : task.completedAt()),
                predecessors.getOrDefault(task.id(), List.of()), task.canComplete(), false);
        }));
    }

    @Override
    public Map<Long, List<GoalDependencyTask>> goalDependencyTasks(Set<Long> goalIds) {
        if (goalIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, Set<Long>> goalsByRoot = links.selectList(Wrappers.<TaskGoalLink>query()
            .apply("goal_id IN (SELECT value FROM json_each({0}))", goalIds.toString())).stream()
            .collect(Collectors.groupingBy(TaskGoalLink::taskId,
                Collectors.mapping(TaskGoalLink::goalId, Collectors.toSet())));
        if (goalsByRoot.isEmpty()) {
            return Map.of();
        }
        Map<Long, Long> rootsByTask = tasks.hierarchy().stream()
            .filter(row -> goalsByRoot.containsKey(row.rootId()))
            .collect(Collectors.toMap(HierarchyRow::taskId, HierarchyRow::rootId));
        if (rootsByTask.isEmpty()) {
            return Map.of();
        }
        List<Task> todo = tasks.selectList(Wrappers.<Task>query().eq("status", TaskStatus.TODO.name())
            .apply("id IN (SELECT value FROM json_each({0}))", rootsByTask.keySet().toString()).orderByAsc("id"));
        Map<Long, List<PredecessorVO>> predecessors =
            directPredecessors(todo.stream().map(Task::id).collect(Collectors.toSet()));
        Map<Long, List<GoalDependencyTask>> grouped = HashMap.newHashMap(goalIds.size());
        for (Task task : todo) {
            GoalDependencyTask fact = new GoalDependencyTask(taskRef(task),
                unmetPredecessors(predecessors.getOrDefault(task.id(), List.of())));
            for (long goalId : goalsByRoot.get(rootsByTask.get(task.id()))) {
                grouped.computeIfAbsent(goalId, ignored -> new ArrayList<>()).add(fact);
            }
        }
        return grouped;
    }

    @Override
    public Map<Long, ReviewTaskFacts> reviewFacts(Set<Long> taskIds) {
        if (taskIds.isEmpty()) {
            return Map.of();
        }
        List<Task> records = tasks.selectList(Wrappers.<Task>query()
            .apply("id IN (SELECT value FROM json_each({0}))", taskIds.toString()));
        AttributionFacts facts = attributionFacts(taskIds);
        return records.stream().collect(Collectors.toMap(Task::id, task -> {
            if (task.deletedAt() != null) {
                PreviewRefVO removed =
                    new PreviewRefVO(RefTargetType.TASK, Long.toString(task.id()), task.name(), true);
                SchedulabilityVO deleted = new SchedulabilityVO(SchedulabilityStatus.NOT_PARTICIPATING, List.of());
                return new ReviewTaskFacts(removed, task.executionScope(), task.completionCriteria(), deleted, deleted);
            }
            HierarchyRow hierarchy = facts.hierarchy().get(task.id());
            List<NotSchedulableReason> blockers = new ArrayList<>();
            if (hierarchy.blockedAncestor()) {
                blockers.add(NotSchedulableReason.ANCESTOR_PAUSED_OR_CANCELLED);
            }
            List<TaskGoalLink> attributions = facts.links(hierarchy);
            if (!attributions.isEmpty()
                && attributions.stream().noneMatch(link -> isReviewPath(link, facts.references()))) {
                blockers.add(NotSchedulableReason.NO_ACTIVE_ATTRIBUTION_PATH);
            }
            List<NotSchedulableReason> legacyBlockers = new ArrayList<>(blockers);
            if (task.status() != TaskStatus.COMPLETED) {
                legacyBlockers.addFirst(NotSchedulableReason.REVIEW_NOT_SCHEDULABLE);
            }
            if (task.status() == TaskStatus.CANCELLED || task.status() == TaskStatus.PAUSED) {
                blockers.addFirst(NotSchedulableReason.REVIEW_NOT_SCHEDULABLE);
            }
            return new ReviewTaskFacts(ref(RefTargetType.TASK, task.id(), task.name()), task.executionScope(),
                task.completionCriteria(), reviewSchedulability(legacyBlockers), reviewSchedulability(blockers));
        }));
    }

    private static SchedulabilityVO reviewSchedulability(List<NotSchedulableReason> blockers) {
        return new SchedulabilityVO(blockers.isEmpty()
            ? SchedulabilityStatus.REVIEW_SCHEDULABLE : SchedulabilityStatus.NOT_SCHEDULABLE, blockers);
    }

    private static boolean isReviewPath(TaskGoalLink link, References refs) {
        GoalRow goal = refs.goals().get(link.goalId());
        boolean usableGoal = goal != null
            && (goal.status() == Goal.Status.ACTIVE || goal.status() == Goal.Status.COMPLETED);
        if (!usableGoal || !isReviewPhase(link.phaseId(), refs)) {
            return false;
        }
        if (link.milestoneId() == null) {
            return true;
        }
        MilestoneRow milestone = refs.milestones().get(link.milestoneId());
        return milestone != null
            && (milestone.status() == Milestone.Status.NOT_ACHIEVED || milestone.status() == Milestone.Status.ACHIEVED)
            && isReviewPhase(milestone.phaseId(), refs);
    }

    private static boolean isReviewPhase(Long phaseId, References refs) {
        if (phaseId == null) {
            return true;
        }
        PhaseRow phase = refs.phases().get(phaseId);
        return phase != null
            && (phase.status() == Phase.Status.IN_PROGRESS || phase.status() == Phase.Status.COMPLETED);
    }

    @Override
    public boolean referencesExist(Set<Long> taskIds) {
        return taskIds.isEmpty() || tasks.countReferences(taskIds.toString()) == taskIds.size();
    }

    private static List<String> displayedPath(List<TaskGoalLink> attributions, References refs) {
        if (attributions.isEmpty()) {
            return List.of();
        }
        TaskGoalLink link = attributions.stream().filter(candidate -> isActivePath(candidate, refs))
            .findFirst().orElse(attributions.getFirst());
        AttributionPath path = attributionPath(link, refs);
        String goal = refs.goals().get(link.goalId()).name();
        return path.phaseId() == null ? List.of(goal) : List.of(goal, refs.phases().get(path.phaseId()).name());
    }

    private static SchedulabilityVO schedulability(Task task, HierarchyRow hierarchy,
        List<TaskGoalLink> attributions, References refs, List<PredecessorVO> predecessors) {
        return switch (task.status()) {
            case COMPLETED -> new SchedulabilityVO(SchedulabilityStatus.NOT_PARTICIPATING,
                List.of(NotSchedulableReason.TASK_COMPLETED));
            case CANCELLED -> new SchedulabilityVO(SchedulabilityStatus.NOT_PARTICIPATING,
                List.of(NotSchedulableReason.TASK_CANCELLED));
            case PAUSED -> new SchedulabilityVO(SchedulabilityStatus.NOT_SCHEDULABLE,
                List.of(NotSchedulableReason.TASK_PAUSED));
            case TODO -> {
                List<NotSchedulableReason> blockers =
                    reasons(task.status(), hierarchy, attributions, refs, predecessors);
                yield new SchedulabilityVO(blockers.isEmpty() ? SchedulabilityStatus.SCHEDULABLE
                    : SchedulabilityStatus.NOT_SCHEDULABLE, blockers);
            }
        };
    }

    private List<Task> requirePath(long taskId) {
        List<Task> path = tasks.ancestors(taskId);
        if (path.isEmpty()) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        return path;
    }

    private static Long actualSeconds(ExecutionRow row) {
        return row == null ? null : seconds(row.durationMillis());
    }

    private static Long liveActualSeconds(ExecutionRow row, Instant now) {
        if (row == null || row.runningStartedAt() == null) {
            return null;
        }
        long running = Math.max(0, now.toEpochMilli() - row.runningStartedAt());
        return seconds(Objects.requireNonNullElse(row.durationMillis(), 0L) + running);
    }

    private static PredecessorVO predecessor(DependencyRow row) {
        boolean satisfied = row.status() == TaskStatus.COMPLETED;
        UnmetReasonVO unmetReason = satisfied || row.unmetReason() == null ? null
            : new UnmetReasonVO(row.unmetReason(), instant(row.unmetReasonAt()));
        return new PredecessorVO(ref(RefTargetType.TASK, row.id(), row.name()), row.status(), satisfied,
            row.status() == TaskStatus.CANCELLED, unmetReason);
    }

    private Map<Long, List<PredecessorVO>> directPredecessors(Set<Long> taskIds) {
        if (taskIds.isEmpty()) {
            return Map.of();
        }
        return tasks.planPredecessors(taskIds.toString()).stream()
            .collect(Collectors.groupingBy(PlanPredecessorRow::taskId, Collectors.mapping(
                row -> predecessor(new DependencyRow(row.id(), row.name(), row.status(), true, null, null)),
                Collectors.toList())));
    }

    private static List<TaskUnmetPredecessorVO> unmetPredecessors(List<PredecessorVO> predecessors) {
        return predecessors.stream().filter(previous -> !previous.satisfied())
            .map(previous -> new TaskUnmetPredecessorVO(RefTargetType.TASK, previous.task().id(),
                previous.task().name(), previous.task().deleted(), previous.status()))
            .toList();
    }

    private static TaskAttributionVO detailAttribution(TaskGoalLink link, References refs) {
        TaskListAttributionVO path = attribution(link, refs);
        return new TaskAttributionVO(path.goal(), refs.goals().get(link.goalId()).status(),
            path.phase(), link.phaseId() == null ? null : refs.phases().get(link.phaseId()).status(),
            path.milestone(), link.milestoneId() == null ? null : refs.milestones().get(link.milestoneId()).status(),
            isActivePath(link, refs));
    }

    private List<TaskBlockedActionVO> blockedActions(long taskId, boolean mcp, boolean hasPendingChange) {
        if (mcp) {
            return List.of();
        }
        List<TaskBlockedActionVO> blockers = new ArrayList<>();
        if (hasBusinessHistory(taskId)) {
            blockers.add(new TaskBlockedActionVO(TaskAction.DELETE, Reason.HAS_BUSINESS_HISTORY));
        }
        if (hasPendingChange) {
            blockers.add(new TaskBlockedActionVO(TaskAction.DELETE, Reason.HAS_PENDING_CHANGE));
        }
        return blockers;
    }

    private boolean hasBusinessHistory(long taskId) {
        return tasks.hasTaskRelations(taskId) || tasks.hasEvidenceOrReview(taskId)
            || !corrections.selectObjs(Wrappers.<AttributionCorrection>query()
                .select("id").eq("task_id", taskId).last("LIMIT 1")).isEmpty()
            || !planVersionItems.selectObjs(Wrappers.<PlanVersionItem>query()
                .select("plan_item_id").eq("task_id", taskId).last("LIMIT 1")).isEmpty()
            || tasks.hasUnplannedActivityOrItemProcessing(taskId);
    }

    @Override
    public TaskListVO list(TaskListQueryDTO filters) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        return list(filters, today, now);
    }

    private TaskListVO list(TaskListQueryDTO filters, LocalDate today, Instant now) {
        Map<Long,
            TaskCatalogRow> records = taskCatalog.selectList(Wrappers.<TaskCatalogRow>query().isNull("deleted_at"))
                .stream()
                .collect(Collectors.toMap(TaskCatalogRow::id, Function.identity()));
        List<TaskCatalogRow> candidates =
            records.values().stream().filter(task -> matchesLocal(task, filters, today)).toList();
        if (candidates.isEmpty()) {
            return new TaskListVO(List.of(), 0);
        }

        Set<Long> candidateIds = candidates.stream().map(TaskCatalogRow::id).collect(Collectors.toSet());
        AttributionFacts facts = attributionFacts(candidateIds);
        References refs = facts.references();
        Map<Long, List<PredecessorVO>> predecessors = directPredecessors(candidateIds);

        Map<Long, ExecutionRow> actual = executionFacts.totals(executionScope(candidateIds, records));
        Set<Long> started = startedTasks(actual.keySet(), records);
        Set<Long> pending = new HashSet<>(tasks.pendingTaskIds());
        List<MatchedTask> matched = new ArrayList<>();
        for (TaskCatalogRow task : candidates) {
            HierarchyRow path = facts.hierarchy().get(task.id());
            List<TaskGoalLink> attributions = facts.links(path);
            boolean hasStarted = started.contains(task.id());
            List<NotSchedulableReason> reasons = reasons(task.status(), path, attributions, refs,
                predecessors.getOrDefault(task.id(), List.of()));
            boolean schedulable = task.status() == TaskStatus.TODO && reasons.isEmpty();
            if (matchesRelations(attributions, hasStarted, schedulable, filters)) {
                matched.add(new MatchedTask(task, attributions, hasStarted, reasons));
            }
        }

        Map<Long, ActivityTagRefVO> tags =
            schedule.tagReferences(matched.stream().map(row -> row.task().activityTagId())
                .filter(Objects::nonNull).collect(Collectors.toSet()));
        Set<Long> paused = executionFacts.pausedTasks(matched.stream().map(row -> row.task().id())
            .filter(id -> {
                ExecutionRow fact = actual.get(id);
                return fact != null && fact.durationMillis() != null && fact.runningStartedAt() == null;
            }).toList(), today);
        List<TaskListItemVO> rows = new ArrayList<>(matched.size());
        for (MatchedTask row : matched) {
            TaskCatalogRow task = row.task();
            ExecutionRow fact = actual.get(task.id());
            List<TaskUnmetPredecessorVO> unmet = filters.includeUnmetPredecessors()
                ? unmetPredecessors(predecessors.getOrDefault(task.id(), List.of())) : null;
            TaskCatalogRow parent = records.get(task.parentId());
            TaskPlanningScopeVO scope = filters.includeScope()
                ? new TaskPlanningScopeVO(task.description(), task.executionScope(), task.completionCriteria()) : null;
            rows.add(new TaskListItemVO(Long.toString(task.id()), task.name(),
                parent == null ? null : ref(RefTargetType.TASK, parent.id(), parent.name()),
                task.status(), task.archivedAt() != null, row.started(),
                row.attributions().stream().map(link -> attribution(link, refs)).toList(),
                task.activityTagId() == null ? null : tags.get(task.activityTagId()), task.priority(),
                task.dueDate(), dueHint(task.status(), task.dueDate(), today), actualSeconds(fact),
                task.estimatedMinutes(), row.reasons(),
                pending.contains(task.id()), fact == null ? null : Instant.ofEpochMilli(fact.lastExecutedAt()),
                Instant.ofEpochMilli(task.updatedAt()), unmet, liveActualSeconds(fact, now),
                paused.contains(task.id()) ? Boolean.TRUE : null, scope));
        }
        rows.sort(order(filters.sort()).thenComparingLong(row -> Long.parseLong(row.taskId())));
        return new TaskListVO(rows, rows.size());
    }

    /**
     * 通过列表筛选的任务及其当前读取事实。
     *
     * @author silas
     * @since 2026-11-25
     */
    private record MatchedTask(TaskCatalogRow task, List<TaskGoalLink> attributions, boolean started,
        List<NotSchedulableReason> reasons) {
    }

    private AttributionFacts attributionFacts(Set<Long> taskIds) {
        Map<Long, HierarchyRow> hierarchy = tasks.hierarchy().stream()
            .filter(row -> taskIds.contains(row.taskId()))
            .collect(Collectors.toMap(HierarchyRow::taskId, Function.identity()));
        Set<Long> roots = hierarchy.values().stream().map(HierarchyRow::rootId).collect(Collectors.toSet());
        List<TaskGoalLink> attributionLinks = roots.isEmpty() ? List.of()
            : links.selectList(Wrappers.<TaskGoalLink>query()
                .apply("task_id IN (SELECT value FROM json_each({0}))", roots.toString()).orderByAsc("id"));
        References refs = goalReferences.references(ids(attributionLinks, TaskGoalLink::goalId),
            ids(attributionLinks, TaskGoalLink::phaseId), ids(attributionLinks, TaskGoalLink::milestoneId));
        return new AttributionFacts(hierarchy,
            attributionLinks.stream().collect(Collectors.groupingBy(TaskGoalLink::taskId)), refs);
    }

    /**
     * 同一读取事务内批量获取的根任务归属。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record AttributionFacts(Map<Long, HierarchyRow> hierarchy, Map<Long, List<TaskGoalLink>> linksByRoot,
        References references) {
        private List<TaskGoalLink> links(HierarchyRow path) {
            return linksByRoot.getOrDefault(path.rootId(), List.of());
        }
    }

    private static Set<Long> executionScope(Set<Long> candidateIds, Map<Long, TaskCatalogRow> records) {
        if (candidateIds.size() == records.size()) {
            return candidateIds;
        }

        // 子任务的执行事实可以使通过筛选的祖先标记为已开始。
        Map<Long, List<TaskCatalogRow>> children = records.values().stream().filter(row -> row.parentId() != null)
            .collect(Collectors.groupingBy(TaskCatalogRow::parentId));
        Set<Long> covered = new HashSet<>(candidateIds);
        Deque<Long> pending = new ArrayDeque<>(candidateIds);
        while (!pending.isEmpty()) {
            for (TaskCatalogRow child : children.getOrDefault(pending.removeFirst(), List.of())) {
                if (covered.add(child.id())) {
                    pending.addLast(child.id());
                }
            }
        }
        return covered;
    }

    private static Set<Long> startedTasks(Set<Long> ownFacts, Map<Long, TaskCatalogRow> records) {
        Set<Long> started = new HashSet<>();
        for (long taskId : ownFacts) {
            Long current = taskId;
            while (current != null && started.add(current)) {
                current = records.get(current).parentId();
            }
        }
        return started;
    }

    private static boolean matchesLocal(TaskCatalogRow task, TaskListQueryDTO query, LocalDate today) {
        return (query.includeArchived() || task.archivedAt() == null)
            && query.statuses().contains(task.status())
            && (query.priorities().isEmpty() || query.priorities().contains(task.priority()))
            && (query.activityTagIds().isEmpty()
                || task.activityTagId() != null && query.activityTagIds().contains(task.activityTagId()))
            && (query.q() == null || task.name().toLowerCase(Locale.ROOT).contains(query.q().toLowerCase(Locale.ROOT)))
            && matchesDeadline(task.dueDate(), query, today);
    }

    private static boolean matchesDeadline(LocalDate date, TaskListQueryDTO query, LocalDate today) {
        if (query.deadline() == null) {
            return true;
        }
        return switch (query.deadline()) {
            case NONE -> date == null;
            case OVERDUE -> date != null && date.isBefore(today);
            case DUE_WITHIN_7_DAYS -> date != null && !date.isBefore(today)
                && !date.isAfter(today.plusDays(LAST_WEEK_OFFSET));
            case RANGE -> date != null && !date.isBefore(query.deadlineFrom()) && !date.isAfter(query.deadlineTo());
        };
    }

    private static boolean matchesRelations(List<TaskGoalLink> attributions, boolean started, boolean schedulable,
        TaskListQueryDTO query) {
        boolean matchesGoals = query.goalIds().isEmpty() && !query.includeIndependent()
            || query.includeIndependent() && attributions.isEmpty()
            || attributions.stream().anyMatch(link -> query.goalIds().contains(link.goalId()));
        return matchesGoals
            && (query.started() == null || (query.started() == StartedFilter.STARTED) == started)
            && (query.schedulable() == null || query.schedulable() == schedulable);
    }

    private static List<NotSchedulableReason> reasons(TaskStatus status, HierarchyRow path,
        List<TaskGoalLink> attributions,
        References refs, List<PredecessorVO> predecessors) {
        if (status != TaskStatus.TODO) {
            return List.of();
        }
        List<NotSchedulableReason> reasons = new ArrayList<>();
        if (path.blockedAncestor()) {
            reasons.add(NotSchedulableReason.ANCESTOR_PAUSED_OR_CANCELLED);
        }
        if (!attributions.isEmpty() && attributions.stream().noneMatch(link -> isActivePath(link, refs))) {
            reasons.add(NotSchedulableReason.NO_ACTIVE_ATTRIBUTION_PATH);
        }
        if (predecessors.stream().anyMatch(previous -> !previous.satisfied())) {
            reasons.add(NotSchedulableReason.DEPENDENCY_UNMET);
        }
        return reasons;
    }

    private static boolean isActivePath(TaskGoalLink link, References refs) {
        return attributionPath(link, refs).active();
    }

    private static AttributionPath attributionPath(TaskGoalLink link, References refs) {
        MilestoneRow milestone = link.milestoneId() == null ? null : refs.milestones().get(link.milestoneId());
        Long phaseId = link.phaseId() != null ? link.phaseId() : milestone == null ? null : milestone.phaseId();
        return new AttributionPath(link.goalId(), refs.goals().get(link.goalId()).status(),
            phaseId, phaseId == null ? null : refs.phases().get(phaseId).status(),
            link.milestoneId(), milestone == null ? null : milestone.status());
    }

    @Override
    public List<LifecycleTaskFacts> lifecycleFacts(long goalId, Long milestoneId) {
        var related = tasks.lifecycleTasks(goalId, milestoneId);
        if (related.isEmpty()) {
            return List.of();
        }
        Set<Long> roots = related.stream().map(LifecycleTaskRow::rootId).collect(Collectors.toSet());
        List<TaskGoalLink> relevant = links.selectList(Wrappers.<TaskGoalLink>query().in("task_id", roots)
            .orderByAsc("goal_id"));
        References refs = goalReferences.references(ids(relevant, TaskGoalLink::goalId),
            ids(relevant, TaskGoalLink::phaseId), ids(relevant, TaskGoalLink::milestoneId));
        Map<Long, List<AttributionPath>> byRoot = relevant.stream().collect(Collectors.groupingBy(TaskGoalLink::taskId,
            Collectors.mapping(link -> attributionPath(link, refs), Collectors.toList())));
        return related.stream().map(task -> new LifecycleTaskFacts(ref(RefTargetType.TASK, task.taskId(), task.name()),
            task.blockedAncestor(), byRoot.get(task.rootId()))).toList();
    }

    private static TaskListAttributionVO attribution(TaskGoalLink link, References refs) {
        GoalRow goal = refs.goals().get(link.goalId());
        PhaseRow phase = link.phaseId() == null ? null : refs.phases().get(link.phaseId());
        MilestoneRow milestone = link.milestoneId() == null ? null : refs.milestones().get(link.milestoneId());
        return new TaskListAttributionVO(ref(RefTargetType.GOAL, goal.id(), goal.name()),
            phase == null ? null : ref(RefTargetType.PHASE, phase.id(), phase.name()),
            milestone == null ? null : ref(RefTargetType.MILESTONE, milestone.id(), milestone.name()));
    }

    private static Set<Long> ids(List<TaskGoalLink> links, Function<TaskGoalLink, Long> accessor) {
        return links.stream().map(accessor).filter(Objects::nonNull).collect(Collectors.toSet());
    }

    private static Comparator<TaskListItemVO> order(TaskSort sort) {
        return switch (sort) {
            case DUE_DATE ->
                Comparator.comparing(TaskListItemVO::dueDate, Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(TaskListItemVO::priority);
            case PRIORITY -> Comparator.comparing(TaskListItemVO::priority);
            case LAST_EXECUTED -> Comparator.comparing(TaskListItemVO::lastExecutedAt,
                Comparator.nullsLast(Comparator.reverseOrder()));
            case UPDATED_AT -> Comparator.comparing(TaskListItemVO::updatedAt, Comparator.reverseOrder());
            case NAME -> Comparator.comparing(TaskListItemVO::name, String.CASE_INSENSITIVE_ORDER);
        };
    }

    private static DueHintVO dueHint(TaskStatus status, LocalDate dueDate, LocalDate today) {
        if (dueDate == null || status == TaskStatus.CANCELLED || status == TaskStatus.COMPLETED) {
            return null;
        }
        long delta = ChronoUnit.DAYS.between(today, dueDate);
        if (delta == 0) {
            return new DueHintVO(DueHintVO.Kind.DUE_TODAY, 0);
        }
        return delta < 0 ? new DueHintVO(DueHintVO.Kind.OVERDUE, -delta)
            : new DueHintVO(DueHintVO.Kind.DAYS_LEFT, delta);
    }

    private static PreviewRefVO taskRef(Task task) {
        return task == null ? null : ref(RefTargetType.TASK, task.id(), task.name());
    }

    private static PreviewRefVO ref(RefTargetType type, long id, String name) {
        return new PreviewRefVO(type, Long.toString(id), name, false);
    }

    private static Instant instant(Long millis) {
        return millis == null ? null : Instant.ofEpochMilli(millis);
    }

    private static List<TaskAction> actions(Task task, boolean mcp) {
        TaskStatus status = task.status();
        if (task.archivedAt() != null) {
            return mcp ? List.of() : List.of(TaskAction.UNARCHIVE);
        }
        if (mcp) {
            return switch (status) {
                case TODO -> List.of(TaskAction.PAUSE, TaskAction.CANCEL);
                case PAUSED -> List.of(TaskAction.RESUME, TaskAction.CANCEL);
                case CANCELLED -> List.of(TaskAction.RESTORE);
                case COMPLETED -> List.of();
            };
        }
        return switch (status) {
            case TODO -> List.of(TaskAction.UPDATE_DETAILS, TaskAction.PAUSE, TaskAction.CANCEL, TaskAction.COMPLETE);
            case PAUSED ->
                List.of(TaskAction.UPDATE_DETAILS, TaskAction.RESUME, TaskAction.CANCEL, TaskAction.COMPLETE);
            case COMPLETED -> List.of(TaskAction.UPDATE_DETAILS, TaskAction.UNDO_COMPLETION, TaskAction.ARCHIVE);
            case CANCELLED -> List.of(TaskAction.UPDATE_DETAILS, TaskAction.RESTORE, TaskAction.ARCHIVE);
        };
    }
}
