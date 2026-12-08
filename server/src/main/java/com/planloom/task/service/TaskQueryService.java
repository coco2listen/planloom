package com.planloom.task.service;

import com.planloom.repetition.service.ReviewSequenceService;
import com.planloom.task.mapper.TaskMapper.DependencyRow;
import com.planloom.task.service.TaskExecutionReadService.ExecutionRow;
import com.planloom.task.mapper.TaskMapper.PlanPredecessorRow;
import com.planloom.task.service.TaskExecutionReadService.RecentExecutionRow;
import com.planloom.execution.model.vo.ExecutionResponseVO.DispositionVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.TaskExecutionDayVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.TaskExecutionEntryVO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentState;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionSegmentVO;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import com.planloom.task.model.enums.TaskEnums.SchedulabilityStatus;
import com.planloom.task.model.vo.DependencyLockVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskBlockedActionVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskBlockedActionVO.Reason;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.PredecessorVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.SchedulabilityVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.SubtaskVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.SubtaskCountsVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.SuccessorVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.TaskAttributionVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.TaskInvestmentVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.TaskReviewVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.TaskStartedVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.UnmetReasonVO;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService.PhaseRow;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.vo.GoalResponseVO.DueHintVO;
import com.planloom.goal.service.GoalAttributionService;
import com.planloom.goal.service.GoalAttributionService.References;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagRefVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.mapper.TaskCatalogMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.mapper.TaskMapper.HierarchyRow;
import com.planloom.task.model.dto.TaskRequestDTO.TaskListQueryDTO;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskCatalogRow;
import com.planloom.task.mapper.TaskMapper.Assignment;
import com.planloom.task.model.enums.TaskEnums.NotSchedulableReason;
import com.planloom.task.model.enums.TaskEnums.StartedFilter;
import com.planloom.task.model.enums.TaskEnums.TaskAction;
import com.planloom.task.model.enums.TaskEnums.TaskField;
import com.planloom.task.model.enums.TaskEnums.TaskSort;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import com.planloom.task.model.vo.TaskResponseVO.TaskListAttributionVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskListItemVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskPlanningScopeVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskListVO;
import com.planloom.task.model.dto.TaskRequestDTO.TaskExecutionFactSearchDTO;
import com.planloom.task.model.vo.TaskResponseVO.TaskExecutionFactVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskUnmetPredecessorVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskVO;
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

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TaskQueryService {
    private static final int RECENT_EXECUTION_DAYS = 7;

    private static final int LAST_WEEK_OFFSET = 6;

    private final TaskMapper tasks;
    private final TaskCatalogMapper taskCatalog;
    private final TaskExecutionReadService executionFacts;
    private final ReviewSequenceService repetition;
    private final GoalAttributionService goalReferences;
    private final ScheduleService schedule;
    private final BusinessDayService businessDays;
    private final Clock clock;

    public TaskVO view(long taskId, LocalDate today) {
        return view(requirePath(taskId), today);
    }

    private TaskVO view(List<Task> path, LocalDate today) {
        Task task = path.getFirst();
        long taskId = task.id();
        Task parent = path.size() > 1 ? path.get(1) : null;
        Task root = parent == null ? null : path.getLast();
        ActivityTagRefVO tag = task.activityTagId() == null ? null : schedule.tagRef(task.activityTagId().toString());
        List<TaskBlockedActionVO> restrictions = blockedActions(taskId);
        List<TaskAction> available = new ArrayList<>(actions(task));
        if (restrictions.isEmpty()) {
            available.add(TaskAction.DELETE);
        }
        return new TaskVO(Long.toString(taskId), task.name(), tag, task.description(),
            task.priority(), task.dueDate(), task.estimatedMinutes(), task.completionCriteria(),
            task.executionScope(), task.materials(), task.steps(), task.needsReview(), task.status(),
            instant(task.archivedAt()), task.completedBusinessDate(),
            task.phaseId() == null ? null : task.phaseId().toString(),
            taskRef(parent), taskRef(root),
            dueHint(task.status(), task.dueDate(), today),
            TaskField.lockedAt(task.status()), List.copyOf(available), restrictions, task.waitingFor());
    }

    public TaskDetailVO detail(long taskId) {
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
        TaskVO view = view(path, today);
        TaskExecutionReadService.HistoryPage recent =
            executionFacts.page(task.id(), task.name(), null, RECENT_EXECUTION_DAYS);
        List<RecentExecutionRow> history = recent.rows();
        return new TaskDetailVO(view, new TaskStartedVO(first != null, first), subtasks,
            new SubtaskCountsVO(done, total),
            scheduling.predecessors(), scheduling.successors(), scheduling.attributions(),
            scheduling.schedulability(), scheduling.unmetPredecessorPhases(), scheduling.unmetPredecessorGoals(),
            new TaskInvestmentVO(task.estimatedMinutes(), actualSeconds(own),
                seconds(subtreeMillis)),
            new TaskReviewVO(task.needsReview(), task.status() == TaskStatus.COMPLETED,
                repetition.sequences(taskId, today, true)),
            recentExecutionDays(history), recent.total(),
            historyCursor(taskId, recent.nextBefore()));
    }

    public TaskExecutionHistoryPageVO executionHistory(long taskId, String before, int limit) {
        Task task = tasks.selectById(taskId);
        if (task == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        LocalDate boundary = historyDate(taskId, before);
        TaskExecutionReadService.HistoryPage page = executionFacts.page(task.id(), task.name(), boundary, limit);
        return new TaskExecutionHistoryPageVO(recentExecutionDays(page.rows()), page.total(),
            historyCursor(taskId, page.nextBefore()));
    }

    public TaskExecutionFactsPageVO searchExecutionFacts(long taskId, TaskExecutionFactSearchDTO query) {
        Task task = tasks.selectActiveById(taskId);
        if (task == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        TaskExecutionReadService.SearchPage page = executionFacts.search(task.id(), task.name(), query);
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
        return history.stream().collect(Collectors.groupingBy(RecentExecutionRow::businessDate,
            LinkedHashMap::new, Collectors.toList())).entrySet().stream()
            .map(day -> new TaskExecutionDayVO(day.getKey(), seconds(day.getValue().getFirst().dayMillis()),
                day.getValue().stream().map(TaskQueryService::executionEntry).toList()))
            .toList();
    }

    private static TaskExecutionEntryVO executionEntry(RecentExecutionRow row) {
        String id = Long.toString(row.id());
        ZoneId zone = ZoneId.of(row.zoneId());
        TimeRange planned = row.plannedStartAt() == null ? null
            : new TimeRange(at(row.plannedStartAt(), zone), at(row.plannedEndAt(), zone));
        return new TaskExecutionEntryVO(row.kind(), id, row.title(), planned, row.executionStatus(),
            seconds(row.durationMillis()), row.estimatedProgress(),
            executionSegments(row),
            row.quickFeedback(),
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
                0L, null, false))
            .toList();
    }

    private static OffsetDateTime at(Long millis, ZoneId zone) {
        return millis == null ? null : OffsetDateTime.ofInstant(Instant.ofEpochMilli(millis), zone);
    }

    private static Long seconds(Long millis) {
        return millis == null ? null : Duration.ofMillis(millis).toSeconds();
    }

    private SchedulingFacts scheduling(List<Task> path) {
        Task task = path.getFirst();
        boolean blockedAncestor = path.stream().skip(1)
            .anyMatch(TaskQueryService::blocksDescendant);
        HierarchyRow hierarchy = new HierarchyRow(task.id(), path.getLast().id(), blockedAncestor);
        List<Assignment> attributions = currentAssignments(task.id());
        References refs = goalReferences.references(ids(attributions, Assignment::goalId),
            ids(attributions, Assignment::phaseId));
        List<DependencyRow> related = tasks.related(task.id());
        List<PredecessorVO> predecessors =
            related.stream().filter(DependencyRow::predecessor).map(TaskQueryService::predecessor).toList();
        List<PreviewRefVO> unmetPhases = unmetPredecessorPhases(attributions, refs);
        List<PreviewRefVO> unmetGoals = unmetPredecessorGoals(attributions, refs);
        return new SchedulingFacts(
            schedulability(task, hierarchy, attributions, refs, predecessors, unmetPhases, unmetGoals),
            attributions.stream().map(link -> detailAttribution(link, refs)).toList(), unmetPhases, unmetGoals,
            predecessors,
            related.stream().filter(row -> !row.predecessor())
                .map(row -> new SuccessorVO(ref(RefTargetType.TASK, row.id(), row.name()), row.status())).toList());
    }

    public RouteTaskFacts routeTask(long taskId) {
        Task task = requirePath(taskId).getFirst();
        List<Assignment> assignments = currentAssignments(taskId);
        return new RouteTaskFacts(assignments.isEmpty() ? null : Long.valueOf(assignments.getFirst().goalId()),
            task.archivedAt() == null && TaskAction.CANCEL.transitionFrom(task.status()) != null);
    }

    private List<Assignment> currentAssignments(long taskId) {
        return tasks.assignments(List.of(taskId).toString());
    }

    private static boolean blocksDescendant(Task task) {
        return task.status() == TaskStatus.PAUSED || task.status() == TaskStatus.CANCELLED;
    }

    public Map<Long, PlanTaskFacts> planFacts(Set<Long> taskIds) {
        if (taskIds.isEmpty()) {
            return Map.of();
        }
        List<Task> records = tasks.selectByIds(taskIds);
        AttributionFacts facts = attributionFacts(taskIds);
        Map<Long, List<PredecessorVO>> predecessors = directPredecessors(taskIds);
        return records.stream().collect(Collectors.toMap(Task::id, task -> {
            HierarchyRow path = facts.hierarchy().get(task.id());
            List<Assignment> attributions = facts.links(task.id());
            List<PreviewRefVO> unmetPhases = unmetPredecessorPhases(attributions, facts.references());
            List<PreviewRefVO> unmetGoals = unmetPredecessorGoals(attributions, facts.references());
            return new PlanTaskFacts(task.name(), displayedPath(attributions, facts.references()),
                schedulability(task, path, attributions, facts.references(), List.of(), unmetPhases, unmetGoals),
                predecessors.getOrDefault(task.id(), List.of()), unmetPhases, unmetGoals, task.canComplete(), false);
        }));
    }

    public Map<Long, PlanTaskFacts> historicalPlanFacts(Set<Long> taskIds) {
        return planFacts(taskIds);
    }

    public Map<Long, TaskReferenceFacts> referenceFacts(Set<Long> taskIds) {
        if (taskIds.isEmpty()) {
            return Map.of();
        }
        List<Assignment> assignments = tasks.assignments(taskIds.toString());
        References refs = references(assignments);
        Map<Long, List<Assignment>> byTask = assignments.stream().collect(Collectors.groupingBy(Assignment::taskId));
        Map<Long, List<PredecessorVO>> predecessors = directPredecessors(taskIds);
        return tasks.names(taskIds).stream().collect(Collectors.toMap(TaskMapper.TaskReferenceRow::id,
            task -> new TaskReferenceFacts(task.name(), displayedPath(byTask.getOrDefault(task.id(), List.of()), refs),
                predecessors.getOrDefault(task.id(), List.of()))));
    }

    public Map<Long, List<GoalDependencyTask>> goalDependencyTasks(Set<Long> goalIds) {
        if (goalIds.isEmpty()) {
            return Map.of();
        }
        List<Assignment> assigned = tasks.todoAssignments(goalIds.toString());
        Set<Long> taskIds = ids(assigned, Assignment::taskId);
        if (taskIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, String> names = tasks.names(taskIds).stream()
            .collect(Collectors.toMap(TaskMapper.TaskReferenceRow::id, TaskMapper.TaskReferenceRow::name));
        Map<Long, List<PredecessorVO>> predecessors = directPredecessors(taskIds);
        List<Assignment> allAttributions = tasks.assignments(taskIds.toString());
        References refs = references(allAttributions);
        Map<Long, List<Assignment>> attributionsByTask = allAttributions.stream()
            .collect(Collectors.groupingBy(Assignment::taskId));
        return assigned.stream().collect(Collectors.groupingBy(Assignment::goalId,
            Collectors.mapping(row -> new GoalDependencyTask(ref(RefTargetType.TASK, row.taskId(),
                names.get(row.taskId())), unmetPredecessors(predecessors.getOrDefault(row.taskId(), List.of())),
                unmetPredecessorPhases(attributionsByTask.getOrDefault(row.taskId(), List.of()), refs),
                unmetPredecessorGoals(attributionsByTask.getOrDefault(row.taskId(), List.of()), refs)),
                Collectors.toList())));
    }

    public Map<Long, ReviewTaskFacts> reviewFacts(Set<Long> taskIds) {
        if (taskIds.isEmpty()) {
            return Map.of();
        }
        List<Task> records = tasks.selectList(Wrappers.<Task>query()
            .apply("id IN (SELECT value FROM json_each({0}))", taskIds.toString()));
        AttributionFacts facts = attributionFacts(taskIds);
        return records.stream().collect(Collectors.toMap(Task::id, task -> {
            HierarchyRow hierarchy = facts.hierarchy().get(task.id());
            List<NotSchedulableReason> blockers = new ArrayList<>();
            if (hierarchy.blockedAncestor()) {
                blockers.add(NotSchedulableReason.ANCESTOR_PAUSED_OR_CANCELLED);
            }
            List<Assignment> attributions = facts.links(task.id());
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

    private static boolean isReviewPath(Assignment link, References refs) {
        GoalRow goal = refs.goals().get(link.goalId());
        boolean usableGoal = goal != null
            && (goal.status() == Goal.Status.ACTIVE || goal.status() == Goal.Status.COMPLETED);
        return usableGoal && isReviewPhase(link.phaseId(), refs);
    }

    private static boolean isReviewPhase(Long phaseId, References refs) {
        if (phaseId == null) {
            return true;
        }
        PhaseRow phase = refs.phases().get(phaseId);
        return phase != null
            && (phase.status() == Phase.Status.IN_PROGRESS || phase.status() == Phase.Status.COMPLETED);
    }

    public boolean referencesExist(Set<Long> taskIds) {
        return taskIds.isEmpty() || tasks.countReferences(taskIds.toString()) == taskIds.size();
    }

    private static List<String> displayedPath(List<Assignment> attributions, References refs) {
        if (attributions.isEmpty()) {
            return List.of();
        }
        Assignment link = attributions.getFirst();
        return List.of(refs.goals().get(link.goalId()).name(), refs.phases().get(link.phaseId()).name());
    }

    private static SchedulabilityVO schedulability(Task task, HierarchyRow hierarchy,
        List<Assignment> attributions, References refs, List<PredecessorVO> predecessors,
        List<PreviewRefVO> unmetPhases, List<PreviewRefVO> unmetGoals) {
        return switch (task.status()) {
            case COMPLETED -> new SchedulabilityVO(SchedulabilityStatus.NOT_PARTICIPATING,
                List.of(NotSchedulableReason.TASK_COMPLETED));
            case CANCELLED -> new SchedulabilityVO(SchedulabilityStatus.NOT_PARTICIPATING,
                List.of(NotSchedulableReason.TASK_CANCELLED));
            case PAUSED -> new SchedulabilityVO(SchedulabilityStatus.NOT_SCHEDULABLE,
                List.of(NotSchedulableReason.TASK_PAUSED));
            case TODO -> {
                List<NotSchedulableReason> blockers =
                    reasons(task.status(), hierarchy, attributions, refs, predecessors, unmetPhases, unmetGoals);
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

    private static TaskAttributionVO detailAttribution(Assignment link, References refs) {
        TaskListAttributionVO path = attribution(link, refs);
        return new TaskAttributionVO(path.goal(), refs.goals().get(link.goalId()).status(),
            path.phase(), refs.phases().get(link.phaseId()).status(),
            isActivePath(link, refs));
    }

    private List<TaskBlockedActionVO> blockedActions(long taskId) {
        List<TaskBlockedActionVO> blockers = new ArrayList<>();
        if (!tasks.children(taskId).isEmpty()) {
            blockers.add(new TaskBlockedActionVO(TaskAction.DELETE, Reason.HAS_SUBTASKS));
        }
        return blockers;
    }

    public TaskListVO list(TaskListQueryDTO filters) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        return list(filters, today, now);
    }

    private TaskListVO list(TaskListQueryDTO filters, LocalDate today, Instant now) {
        Map<Long,
            TaskCatalogRow> records = taskCatalog.selectList(Wrappers.<TaskCatalogRow>query())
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
        List<MatchedTask> matched = new ArrayList<>();
        for (TaskCatalogRow task : candidates) {
            HierarchyRow path = facts.hierarchy().get(task.id());
            List<Assignment> attributions = facts.links(task.id());
            boolean hasStarted = started.contains(task.id());
            List<PreviewRefVO> unmetPhases = unmetPredecessorPhases(attributions, refs);
            List<PreviewRefVO> unmetGoals = unmetPredecessorGoals(attributions, refs);
            List<NotSchedulableReason> reasons = reasons(task.status(), path, attributions, refs,
                predecessors.getOrDefault(task.id(), List.of()), unmetPhases, unmetGoals);
            boolean schedulable = task.status() == TaskStatus.TODO && reasons.isEmpty();
            if (matchesRelations(attributions, hasStarted, schedulable, filters)) {
                matched.add(new MatchedTask(task, attributions, hasStarted, reasons, unmetPhases, unmetGoals));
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
                fact == null ? null : Instant.ofEpochMilli(fact.lastExecutedAt()),
                Instant.ofEpochMilli(task.updatedAt()), unmet, row.unmetPredecessorPhases(),
                row.unmetPredecessorGoals(),
                liveActualSeconds(fact, now),
                paused.contains(task.id()) ? Boolean.TRUE : null, scope));
        }
        rows.sort(order(filters.sort()).thenComparingLong(row -> Long.parseLong(row.taskId())));
        return new TaskListVO(rows, rows.size());
    }

    private record MatchedTask(TaskCatalogRow task, List<Assignment> attributions, boolean started,
        List<NotSchedulableReason> reasons, List<PreviewRefVO> unmetPredecessorPhases,
        List<PreviewRefVO> unmetPredecessorGoals) {
    }

    private AttributionFacts attributionFacts(Set<Long> taskIds) {
        Map<Long, HierarchyRow> hierarchy = tasks.hierarchy().stream()
            .filter(row -> taskIds.contains(row.taskId()))
            .collect(Collectors.toMap(HierarchyRow::taskId, Function.identity()));
        List<Assignment> assignments = tasks.assignments(taskIds.toString());
        return new AttributionFacts(hierarchy,
            assignments.stream().collect(Collectors.groupingBy(Assignment::taskId)), references(assignments));
    }

    private References references(List<Assignment> assignments) {
        return goalReferences.references(ids(assignments, Assignment::goalId),
            ids(assignments, Assignment::phaseId));
    }

    private record AttributionFacts(Map<Long, HierarchyRow> hierarchy, Map<Long, List<Assignment>> linksByTask,
        References references) {
        private List<Assignment> links(long taskId) {
            return linksByTask.getOrDefault(taskId, List.of());
        }
    }

    private static Set<Long> executionScope(Set<Long> candidateIds, Map<Long, TaskCatalogRow> records) {
        if (candidateIds.size() == records.size()) {
            return candidateIds;
        }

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

    private static boolean matchesRelations(List<Assignment> attributions, boolean started, boolean schedulable,
        TaskListQueryDTO query) {
        boolean matchesGoals = query.goalIds().isEmpty() && !query.includeIndependent()
            || query.includeIndependent() && attributions.isEmpty()
            || attributions.stream().anyMatch(link -> query.goalIds().contains(link.goalId()));
        return matchesGoals
            && (query.started() == null || (query.started() == StartedFilter.STARTED) == started)
            && (query.schedulable() == null || query.schedulable() == schedulable);
    }

    private static List<NotSchedulableReason> reasons(TaskStatus status, HierarchyRow path,
        List<Assignment> attributions,
        References refs, List<PredecessorVO> predecessors, List<PreviewRefVO> unmetPhases,
        List<PreviewRefVO> unmetGoals) {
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
        if (!unmetPhases.isEmpty()) {
            reasons.add(NotSchedulableReason.PHASE_PRECEDENCE_UNMET);
        }
        if (!unmetGoals.isEmpty()) {
            reasons.add(NotSchedulableReason.GOAL_PRECEDENCE_UNMET);
        }
        return reasons;
    }

    private static List<PreviewRefVO> unmetPredecessorGoals(List<Assignment> attributions, References refs) {
        return attributions.stream()
            .flatMap(link -> refs.goals().get(link.goalId()).unmetPredecessorGoals().stream())
            .distinct().toList();
    }

    private static List<PreviewRefVO> unmetPredecessorPhases(List<Assignment> attributions, References refs) {
        return attributions.stream()
            .flatMap(link -> refs.phases().get(link.phaseId()).unmetPredecessorPhases().stream())
            .distinct().toList();
    }

    private static boolean isActivePath(Assignment link, References refs) {
        GoalRow goal = refs.goals().get(link.goalId());
        Phase.Status phaseStatus = refs.phases().get(link.phaseId()).status();
        return goal.archivedAt() == null && goal.status() == Goal.Status.ACTIVE
            && (phaseStatus == Phase.Status.NOT_STARTED || phaseStatus == Phase.Status.IN_PROGRESS);
    }

    private static TaskListAttributionVO attribution(Assignment link, References refs) {
        GoalRow goal = refs.goals().get(link.goalId());
        PhaseRow phase = refs.phases().get(link.phaseId());
        return new TaskListAttributionVO(ref(RefTargetType.GOAL, goal.id(), goal.name()),
            ref(RefTargetType.PHASE, phase.id(), phase.name()));
    }

    private static Set<Long> ids(List<Assignment> links, Function<Assignment, Long> accessor) {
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

    private static List<TaskAction> actions(Task task) {
        TaskStatus status = task.status();
        if (task.archivedAt() != null) {
            return List.of(TaskAction.UNARCHIVE);
        }
        return switch (status) {
            case TODO -> List.of(TaskAction.UPDATE_DETAILS, TaskAction.PAUSE, TaskAction.CANCEL, TaskAction.COMPLETE);
            case PAUSED ->
                List.of(TaskAction.UPDATE_DETAILS, TaskAction.RESUME, TaskAction.CANCEL, TaskAction.COMPLETE);
            case COMPLETED -> List.of(TaskAction.UPDATE_DETAILS, TaskAction.UNDO_COMPLETION, TaskAction.ARCHIVE);
            case CANCELLED -> List.of(TaskAction.UPDATE_DETAILS, TaskAction.RESTORE, TaskAction.ARCHIVE);
        };
    }

    private record SchedulingFacts(SchedulabilityVO schedulability, List<TaskAttributionVO> attributions,
        List<PreviewRefVO> unmetPredecessorPhases, List<PreviewRefVO> unmetPredecessorGoals,
        List<PredecessorVO> predecessors, List<SuccessorVO> successors) {
    }

    public record RouteTaskFacts(Long goalId, boolean cancellable) {
    }

    public record GoalDependencyTask(PreviewRefVO task, List<TaskUnmetPredecessorVO> unmetPredecessors,
        List<PreviewRefVO> unmetPredecessorPhases, List<PreviewRefVO> unmetPredecessorGoals) {
    }

    public record ReviewTaskFacts(PreviewRefVO task, String lockedScope, String completionCriteria,
        SchedulabilityVO schedulability, SchedulabilityVO learningSchedulability) {
    }

    public record TaskReferenceFacts(String name, List<String> goalPath, List<PredecessorVO> predecessors) {
        public List<PredecessorVO> unmetPredecessors() {
            return predecessors.stream().filter(predecessor -> !predecessor.satisfied()).toList();
        }
    }

    public record PlanTaskFacts(String name, List<String> goalPath, SchedulabilityVO schedulability,
        List<PredecessorVO> predecessors, List<PreviewRefVO> unmetPredecessorPhases,
        List<PreviewRefVO> unmetPredecessorGoals, boolean completable,
        boolean deleted) {
        public DependencyLockVO dependencyLock() {
            return new DependencyLockVO(predecessors.stream().filter(predecessor -> !predecessor.satisfied()).toList(),
                unmetPredecessorPhases, unmetPredecessorGoals);
        }
    }
}
