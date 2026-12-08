package com.planloom.goal.service;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.DependencyGraph;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.patch.FieldEdits;
import com.planloom.decision.model.enums.DecisionEnums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.decision.service.DecisionService.DeletedTarget;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.converter.GoalReadConverter.PhaseProgress;
import com.planloom.goal.mapper.GoalAttributionMapper;
import com.planloom.goal.mapper.GoalAttributionMapper.GoalRecord;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.GoalMapper.PhaseTask;
import com.planloom.goal.mapper.GoalMapper.PhaseTaskCount;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.model.dto.GoalRequestDTO.ChangeGoalRouteDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.CreateGoalDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.CreateGoalPhaseDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.CreateGoalTaskDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.CreatePhaseDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.GoalListQueryDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.AddPhaseDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.AddPrecedenceDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.AddTaskDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.CancelPhaseDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.CancelTaskDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.NewPhaseDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.NewTaskDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.PhaseRefDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.PrecedenceIdsDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.RemovePrecedenceDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.TaskScopeDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.RouteEditDTO.UpdateTaskScopeDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.SwitchPhaseDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.UpdateGoalDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.UpdatePhaseDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.GoalPrecedence;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.vo.GoalResponseVO.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalDetailVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalImpactVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalListItemVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalListVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalTaskDependencyVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalUpdateResultVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalWriteOutcomeVO.Outcome;
import com.planloom.goal.model.vo.GoalResponseVO.IdMappingVO;
import com.planloom.goal.model.vo.GoalResponseVO.IdMappingVO.Type;
import com.planloom.goal.model.vo.GoalResponseVO.PhaseVO;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService.References;
import com.planloom.rule.service.RuleService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.model.dto.TaskRequestDTO.CreateTaskDTO;
import com.planloom.task.model.dto.TaskRequestDTO.CreateTaskDependencyDTO;
import com.planloom.task.model.dto.TaskRequestDTO.UpdateTaskDetailsDTO;
import com.planloom.task.service.TaskExecutionReadService;
import com.planloom.task.service.TaskExecutionReadService.Investment;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.GoalDependencyTask;
import com.planloom.task.service.TaskQueryService.RouteTaskFacts;
import com.planloom.task.service.TaskService;
import com.planloom.task.service.TaskService.NestedTask;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GoalService {
    private static final String ID_COL = "id";
    private static final String COMPLETION_CRITERIA = "completionCriteria";
    private static final String DEADLINE_DATE = "deadlineDate";
    private static final String PRIORITY = "priority";
    private static final int DUE_SOON_DAYS = 6;

    private final GoalMapper mapper;
    private final PhaseMapper phaseRows;
    private final GoalReadConverter views;
    private final GoalAttributionService attribution;
    private final CrossLayerDependencyValidator crossLayerDependencies;
    private final GoalAttributionMapper attributionMapper;
    private final TaskService tasks;
    private final TaskExecutionReadService execution;
    private final TaskQueryService taskQuery;
    private final BusinessDayService businessDays;
    private final RuleService rules;
    private final DecisionService decisions;
    private final IdentifierGenerator identifiers;
    private final Clock clock;

    @Transactional(rollbackFor = RuntimeException.class)
    public GoalCreatedVO create(CreateGoalDTO input) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        long goalId = nextId(input);
        long time = now.toEpochMilli();
        Map<String, IdMappingVO> refs = new LinkedHashMap<>();
        input.phases().forEach(phase -> allocate(refs, phase.clientRef(), Type.PHASE));
        input.tasks().forEach(task -> allocate(refs, task.clientRef(), Type.TASK));

        Goal goal = new Goal(goalId, input.name(), input.description(), input.currentLevel(), input.expectedOutcome(),
            input.completionCriteria(), input.deadlineDate(), input.resourceLimits(),
            Objects.requireNonNullElse(input.priority(), Goal.Priority.MEDIUM), Goal.Status.ACTIVE, null, time,
            time, input.nature(), input.progressNote(), Boolean.TRUE.equals(input.recentFocus()));
        mapper.insert(goal);
        if (!input.predecessorGoalIds().isEmpty()) {
            updateGoalPrecedences(goal, input.predecessorGoalIds());
        }
        insertPhases(input.phases(), refs, goalId, time);

        if (!input.tasks().isEmpty()) {
            List<NestedTask> nested = input.tasks().stream()
                .map(task -> new NestedTask(resolve(refs, task.clientRef(), Type.TASK), taskInput(task, refs)))
                .toList();
            tasks.createNested(nested, now);
        }
        return new GoalCreatedVO(detailAt(goalId, today), List.copyOf(refs.values()));
    }

    public GoalDetailVO detail(long id) {
        return detailAt(id, businessDays.currentDate(clock.instant()));
    }

    public PhaseVO phase(long goal, long phase) {
        Goal owner = requireGoal(goal);
        Phase row = phaseRows.selectById(phase);
        if (row == null || row.goalId() != goal) {
            throw notFound("未找到阶段");
        }
        List<Phase> phases = mapper.phases(goal);
        List<PhasePrecedence> edges = mapper.precedences(goal);
        Map<Long, PhaseTaskCount> counts = phaseTaskCounts(phases.stream().map(Phase::id).toList());
        return views.phases(owner, List.of(row), edges, counts, phaseBlockers(phases, edges, counts),
            attribution.references(Set.of(goal), Set.of()).goals().get(goal).unmetPredecessorGoals()).getFirst();
    }

    public GoalListVO list(GoalListQueryDTO filters) {
        LocalDate today = businessDays.today();
        List<Goal> goals = mapper.list(filters, today, today.plusDays(DUE_SOON_DAYS));
        if (filters.q() != null) {
            String name = filters.q().toLowerCase(Locale.ROOT);
            goals = goals.stream().filter(goal -> goal.name().toLowerCase(Locale.ROOT).contains(name)).toList();
        }
        List<Phase> phases = goals.isEmpty() ? List.of()
            : phaseRows.selectList(Wrappers.<Phase>query().apply("goal_id IN (SELECT value FROM json_each({0}))",
                goals.stream().map(Goal::id).toList().toString()));
        Map<Long, List<Phase>> byGoal = phases.stream().collect(Collectors.groupingBy(Phase::goalId));
        Map<Long, PhaseTaskCount> counts = phaseTaskCounts(phases.stream().map(Phase::id).toList());
        Map<Long, Investment> investments = goalInvestments(phases, YearMonth.from(today));
        Set<Long> goalIds = goals.stream().map(Goal::id).collect(Collectors.toSet());
        References references = attribution.references(goalIds, Set.of());
        Map<Long, List<GoalDependencyTask>> taskDependencies = taskQuery.goalDependencyTasks(goalIds);
        List<GoalListItemVO> items = goals.stream()
            .map(goal -> {
                PhaseProgress progress = PhaseProgress.from(
                    views.phases(goal, byGoal.getOrDefault(goal.id(), List.of()), List.of(), counts, Map.of(),
                        List.of()));
                List<GoalDependencyTask> todo = taskDependencies.getOrDefault(goal.id(), List.of());
                List<GoalTaskDependencyVO> blockers = dependencyBlockers(todo);
                return views.item(goal, references.goals().get(goal.id()), progress, investments.get(goal.id()),
                    today, blockers.size() == todo.size() ? blockers : List.of(), filters.includeDependencyBlockers());
            })
            .filter(item -> filters.statuses().isEmpty() || filters.statuses().contains(item.status()))
            .filter(item -> item.deadlineHint() != null || filters.deadline() != GoalListQueryDTO.Deadline.OVERDUE
                && filters.deadline() != GoalListQueryDTO.Deadline.DUE_WITHIN_7_DAYS)
            .sorted(order(filters.sort()).thenComparingLong(item -> Long.parseLong(item.goalId())))
            .toList();
        return new GoalListVO(items, items.size());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public GoalUpdateResultVO updateGoal(long goalId, UpdateGoalDTO input) {
        Goal current = requireGoal(goalId);
        FieldEdits edits = new FieldEdits();
        Goal next = new Goal(goalId,
            edits.submit("name", current.name(), input.name()),
            edits.submitNullable("description", current.description(), input.description()),
            edits.submitNullable("currentLevel", current.currentLevel(), input.currentLevel()),
            edits.submitNullable("expectedOutcome", current.expectedOutcome(), input.expectedOutcome()),
            edits.submitNullable(COMPLETION_CRITERIA, current.completionCriteria(), input.completionCriteria()),
            edits.submitNullable(DEADLINE_DATE, current.deadlineDate(), input.deadlineDate()),
            edits.submitNullable("resourceLimits", current.resourceLimits(), input.resourceLimits()),
            edits.submit(PRIORITY, current.priority(), input.priority()),
            current.status(), current.archivedAt(), current.createdAt(), clock.millis(),
            edits.submitNullable("nature", current.nature(), input.nature()),
            edits.submitNullable("progressNote", current.progressNote(), input.progressNote()),
            edits.submit("recentFocus", current.recentFocus(), input.recentFocus()));
        boolean precedenceChanged = false;
        if (input.predecessorGoalIds() == null) {
            edits.requireSubmitted();
        } else {
            precedenceChanged = updateGoalPrecedences(current, input.predecessorGoalIds());
        }
        if (edits.changed() || precedenceChanged) {
            mapper.updateGoalProperties(next);
        }
        boolean impact = edits.changed(DEADLINE_DATE) || edits.changed(PRIORITY) || edits.changed(COMPLETION_CRITERIA);
        return new GoalUpdateResultVO(detail(goalId).goal(),
            impact ? new GoalImpactVO(mapper.todoTaskCount(goalId)) : null);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public PhaseVO createPhase(long goalId, CreatePhaseDTO input) {
        requireEditableChildren(requireGoal(goalId));
        List<Phase> existing = mapper.phases(goalId);
        int order = existing.stream().mapToInt(Phase::displayOrder).max().orElse(-1) + 1;
        long id = nextId(input);
        long time = clock.millis();
        Phase phase = new Phase(id, goalId, input.name(), input.description(), input.expectedDate(),
            Phase.Status.NOT_STARTED, order, time, time);
        Set<Long> allowed = existing.stream().map(Phase::id).collect(Collectors.toSet());
        List<PhasePrecedence> added = predecessors(phase, input.predecessorPhaseIds(), allowed);
        phaseRows.insert(phase);
        updatePrecedences(goalId, added, List.of());
        return phase(goalId, id);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public PhaseVO updatePhase(long phaseId, UpdatePhaseDTO input) {
        Phase current = phaseRows.selectById(phaseId);
        if (current == null) {
            throw notFound("未找到阶段");
        }
        long goalId = current.goalId();
        requireEditableChildren(requireGoal(goalId));
        FieldEdits edits = new FieldEdits();
        Phase next = new Phase(current.id(), goalId, edits.submit("name", current.name(), input.name()),
            edits.submitNullable("description", current.description(), input.description()),
            edits.submitNullable("expectedDate", current.expectedDate(), input.expectedDate()), current.status(),
            current.displayOrder(), current.createdAt(), clock.millis());
        if (input.predecessorPhaseIds() == null) {
            edits.requireSubmitted();
        } else {
            List<PhasePrecedence> previous = mapper.precedences(goalId, phaseId).stream()
                .filter(edge -> edge.successorPhaseId() == phaseId).toList();
            Set<Long> allowed = mapper.phases(goalId).stream().map(Phase::id).collect(Collectors.toSet());
            List<PhasePrecedence> proposed = predecessors(current, input.predecessorPhaseIds(), allowed);
            updatePrecedences(goalId, proposed.stream().filter(edge -> !previous.contains(edge)).toList(),
                previous.stream().filter(edge -> !proposed.contains(edge)).toList());
        }
        if (edits.changed()) {
            mapper.updatePhaseInfo(next);
        }
        return phase(goalId, phaseId);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public GoalDetailVO changeRoute(long goalId, ChangeGoalRouteDTO input) {
        Instant now = clock.instant();
        Goal goal = requireMutableGoal(goalId);
        List<RouteEditDTO> edits = input.edits();

        Map<Long, Phase> phases = mapper.phases(goalId).stream()
            .collect(Collectors.toMap(Phase::id, Function.identity()));
        Map<String, Long> newPhases = new LinkedHashMap<>();
        Map<String, Long> newTasks = HashMap.newHashMap(edits.size());
        Set<String> clientRefs = new HashSet<>();
        int order = phases.values().stream().mapToInt(Phase::displayOrder).max().orElse(-1) + 1;
        long time = now.toEpochMilli();
        for (RouteEditDTO edit : edits) {
            if (edit instanceof AddPhaseDTO add) {
                NewPhaseDTO phase = add.addPhase();
                long id = reserve(phase.clientRef(), clientRefs, newPhases);
                Phase row = new Phase(id, goalId, phase.name(), phase.description(), phase.expectedDate(),
                    Phase.Status.NOT_STARTED, order++, time, time);
                phases.put(id, row);
                phaseRows.insert(row);
            } else if (edit instanceof AddTaskDTO add) {
                reserve(add.addTask().clientRef(), clientRefs, newTasks);
            }
        }

        List<PhasePrecedence> added = new ArrayList<>();
        List<PhasePrecedence> removed = new ArrayList<>();
        Set<PhasePrecedence> previous = Set.copyOf(mapper.precedences(goalId));
        Set<PhasePrecedence> touched = new HashSet<>();
        Set<Long> cancelled = new HashSet<>();
        for (RouteEditDTO edit : edits) {
            switch (edit) {
                case AddPrecedenceDTO add: {
                    long predecessor = resolvePhaseRef(add.addPrecedence().predecessor(), phases, newPhases);
                    long successor = resolvePhaseRef(add.addPrecedence().successor(), phases, newPhases);
                    PhasePrecedence edge = new PhasePrecedence(goalId, predecessor, successor);
                    if (previous.contains(edge) || !touched.add(edge)) {
                        throw invalidReference("阶段先后关系已存在或重复");
                    }
                    added.add(edge);
                    break;
                }
                case RemovePrecedenceDTO remove: {
                    PrecedenceIdsDTO ids = remove.removePrecedence();
                    PhasePrecedence edge = new PhasePrecedence(goalId, parseRefId(ids.predecessorPhaseId()),
                        parseRefId(ids.successorPhaseId()));
                    if (!previous.contains(edge) || !touched.add(edge)) {
                        throw invalidReference("阶段先后关系不存在或重复");
                    }
                    removed.add(edge);
                    break;
                }
                case CancelPhaseDTO cancel: {
                    long id = parseRefId(cancel.cancelPhase().phaseId());
                    Phase phase = requirePhase(id, phases);
                    if (!cancelled.add(id) || phase.status() == Phase.Status.CANCELLED) {
                        throw invalidTransition("阶段已取消或重复取消");
                    }
                    mapper.updatePhaseStatus(new Phase(id, goalId, phase.name(), phase.description(),
                        phase.expectedDate(), Phase.Status.CANCELLED, phase.displayOrder(), phase.createdAt(), time));
                    break;
                }
                default:
                    break;
            }
        }

        updatePrecedences(goalId, added, removed);
        applyRouteTaskEdits(goal, edits, newTasks, phases, newPhases, now);
        return detail(goalId);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public GoalDetailVO switchPhase(long goalId, SwitchPhaseDTO input) {
        Instant now = clock.instant();
        List<Long> start = parseUniqueIds(input.startPhaseIds());
        if (start.isEmpty()) {
            throw invalidReference("请指定需要开始的阶段");
        }
        Goal goal = requireMutableGoal(goalId);
        if (goal.status() != Goal.Status.ACTIVE) {
            throw goalConflict(effectiveStatus(goal));
        }
        Map<Long, Phase> phases = mapper.phases(goalId).stream()
            .collect(Collectors.toMap(Phase::id, Function.identity()));
        Map<Long, PhaseTaskCount> counts = phaseTaskCounts(phases.keySet());
        DependencyGraph<Long> precedence = GoalAttributionService.phaseGraph(mapper.precedences(goalId));
        for (long id : start) {
            Phase phase = phases.get(id);
            if (phase == null || PhaseTaskCount.status(phase, counts.get(id)) != Phase.Status.NOT_STARTED) {
                throw invalidTransition("只能开始本目标下尚未开始且未完成的阶段");
            }
            if (!GoalAttributionService.unmetPhaseIds(precedence, id,
                predecessor -> PhaseTaskCount.status(phases.get(predecessor), counts.get(predecessor))).isEmpty()) {
                throw invalidTransition("前置阶段尚未完成");
            }
            mapper.updatePhaseStatus(new Phase(phase.id(), goalId, phase.name(), phase.description(),
                phase.expectedDate(), Phase.Status.IN_PROGRESS, phase.displayOrder(), phase.createdAt(),
                now.toEpochMilli()));
        }
        return detail(goalId);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public GoalWriteOutcomeVO lifecycle(long id, LifecycleAction action) {
        Goal goal = requireGoal(id);
        Goal.Status current = detail(id).goal().status();
        if (goal.archivedAt() != null) {
            throw goalConflict(current);
        }
        mapper.updateGoalLifecycle(goal.id(), action.nextStatus(current), goal.archivedAt(), clock.millis());
        return new GoalWriteOutcomeVO(Outcome.APPLIED, detail(id).goal());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public GoalHeaderVO archive(long id, boolean archive) {
        Goal goal = requireGoal(id);
        Goal.Status current = detail(id).goal().status();
        boolean terminal = current == Goal.Status.CANCELLED || current == Goal.Status.COMPLETED;
        boolean archived = goal.archivedAt() != null;
        boolean cannotArchive = archive && !terminal;
        if (archive == archived || cannotArchive) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                "目标当前状态不允许此操作", problem -> problem.setCurrentStatus(current.name()));
        }
        long time = clock.millis();
        mapper.updateGoalLifecycle(id, goal.status(), archive ? time : null, time);
        return detail(id).goal();
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteGoal(long id) {
        if (!mapper.exists(Wrappers.<Goal>query().eq(ID_COL, id))) {
            throw notFound("未找到目标");
        }
        long taskCount = mapper.assignedTaskCount(id);
        if (taskCount > 0) {
            throw deletionBlocked("目标的阶段仍有所属任务", taskCount);
        }
        Set<DeletedTarget> targets = new HashSet<>();
        targets.add(new DeletedTarget(LinkTargetType.GOAL, id));
        mapper.phaseIds(id).forEach(phaseId -> targets.add(new DeletedTarget(LinkTargetType.PHASE, phaseId)));
        rules.unlinkDeletedGoal(id, clock.instant());
        decisions.unlinkDeletedTargets(targets);
        mapper.deleteById(id);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void deletePhase(long id) {
        if (!phaseRows.exists(Wrappers.<Phase>query().eq(ID_COL, id))) {
            throw notFound("未找到阶段");
        }
        long taskCount = phaseRows.assignedTaskCount(id);
        if (taskCount > 0) {
            throw deletionBlocked("阶段仍有所属任务", taskCount);
        }
        decisions.unlinkDeletedTarget(LinkTargetType.PHASE, id);
        phaseRows.deleteById(id);
    }

    private void insertPhases(List<CreateGoalPhaseDTO> requestedPhases, Map<String, IdMappingVO> refs, long goalId,
        long time) {
        List<Phase> phases = new ArrayList<>(requestedPhases.size());
        List<PhasePrecedence> edges = new ArrayList<>();
        for (CreateGoalPhaseDTO inputPhase : requestedPhases) {
            long id = resolve(refs, inputPhase.clientRef(), Type.PHASE);
            Phase phase = new Phase(id, goalId, inputPhase.name(), inputPhase.description(), inputPhase.expectedDate(),
                Phase.Status.NOT_STARTED, phases.size(), time, time);
            phases.add(phase);
            phaseRows.insert(phase);

            Set<Long> seen = new HashSet<>();
            for (String ref : inputPhase.predecessorRefs()) {
                long predecessor = resolve(refs, ref, Type.PHASE);
                if (!seen.add(predecessor)) {
                    throw invalidReference("阶段的前驱引用重复");
                }
                edges.add(new PhasePrecedence(goalId, predecessor, id));
            }
        }
        updatePrecedences(goalId, edges, List.of());
    }

    private void applyRouteTaskEdits(Goal goal, List<RouteEditDTO> edits, Map<String, Long> newTasks,
        Map<Long, Phase> phases, Map<String, Long> newPhases, Instant now) {
        List<Runnable> writes = new ArrayList<>();
        List<NestedTask> additions = new ArrayList<>();
        Set<Long> changed = new HashSet<>();
        Set<Long> cancellations = edits.stream().filter(CancelTaskDTO.class::isInstance).map(CancelTaskDTO.class::cast)
            .map(edit -> parseRefId(edit.cancelTask().taskId())).collect(Collectors.toSet());
        for (RouteEditDTO edit : edits) {
            switch (edit) {
                case AddTaskDTO add: {
                    NewTaskDTO input = add.addTask();
                    long id = newTasks.get(input.clientRef());
                    if (input.parentTaskId() != null) {
                        long parentId = parseRefId(input.parentTaskId());
                        RouteTaskFacts parent = requireRouteTask(goal, parentId);
                        if (cancellations.contains(parentId) || !parent.cancellable()) {
                            throw invalidReference("新子任务的父任务必须是未归档的待办或暂停任务");
                        }
                    }
                    CreateTaskDTO task = CreateTaskDTO.builder().name(input.name())
                        .executionScope(input.executionScope()).completionCriteria(input.completionCriteria())
                        .parentTaskId(input.parentTaskId())
                        .phaseId(Long.toString(resolvePhaseRef(input.phase(), phases, newPhases))).build();
                    additions.add(new NestedTask(id, task));
                    break;
                }
                case UpdateTaskScopeDTO update: {
                    TaskScopeDTO input = update.updateTaskScope();
                    long taskId = requireUniqueEditedTask(goal, input.taskId(), changed);
                    if (!present(input.executionScope()) && !present(input.completionCriteria())) {
                        throw invalidReference("任务范围修订需要明确指定范围或完成标准");
                    }
                    UpdateTaskDetailsDTO patch = UpdateTaskDetailsDTO.builder().executionScope(input.executionScope())
                        .completionCriteria(input.completionCriteria()).build();
                    writes.add(tasks.prepareRouteScope(taskId, patch, now));
                    break;
                }
                case CancelTaskDTO cancel: {
                    long taskId = requireUniqueEditedTask(goal, cancel.cancelTask().taskId(), changed);
                    writes.add(tasks.prepareRouteCancellation(taskId, now));
                    break;
                }
                default:
                    break;
            }
        }
        if (!additions.isEmpty()) {
            tasks.createNested(additions, now);
        }
        writes.forEach(Runnable::run);
    }

    private void updatePrecedences(long goalId, List<PhasePrecedence> added, List<PhasePrecedence> removed) {
        if (added.isEmpty() && removed.isEmpty()) {
            return;
        }
        Set<PhasePrecedence> edges = new LinkedHashSet<>(mapper.precedences(goalId));
        edges.removeAll(removed);
        edges.addAll(added);
        DependencyGraph<Long> precedence = GoalAttributionService.phaseGraph(edges);
        precedence.cycle().ifPresent(path -> {
            GraphViolation violation = new GraphViolation(GraphViolation.Relation.PHASE_PRECEDENCE,
                GraphViolation.Kind.CYCLE, path.stream().map(String::valueOf).toList());
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
                "阶段先后关系存在环", problem -> problem.setGraphViolation(violation));
        });
        if (!added.isEmpty()) {
            Map<Long, Phase> phases = mapper.phases(goalId).stream()
                .collect(Collectors.toMap(Phase::id, Function.identity()));
            Map<Long, PhaseTaskCount> counts = phaseTaskCounts(phases.keySet());
            Function<Long, Phase.Status> currentStatus = id -> PhaseTaskCount.status(phases.get(id), counts.get(id));
            for (PhasePrecedence edge : added) {
                if (currentStatus.apply(edge.successorPhaseId()) != Phase.Status.COMPLETED) {
                    continue;
                }
                long predecessorId = edge.predecessorPhaseId();
                List<Long> unmetAncestors =
                    GoalAttributionService.unmetPhaseIds(precedence, predecessorId, currentStatus);
                if (!currentStatus.apply(predecessorId).satisfiesPrecedence() || !unmetAncestors.isEmpty()) {
                    throw invalidReference("不能为已完成的阶段新增未满足的前置阶段");
                }
            }
        }
        removed.forEach(mapper::deletePrecedence);
        added.forEach(mapper::insertPrecedence);
        if (!added.isEmpty()) {
            crossLayerDependencies.validate();
        }
    }

    private boolean updateGoalPrecedences(Goal goal, List<String> predecessorIds) {
        long goalId = goal.id();
        List<GoalPrecedence> existing = attributionMapper.goalPrecedences();
        Set<GoalPrecedence> previous = existing.stream().filter(edge -> edge.successorGoalId() == goalId)
            .collect(Collectors.toCollection(LinkedHashSet::new));
        Set<GoalPrecedence> proposed = new LinkedHashSet<>();
        for (String value : predecessorIds) {
            long predecessorId = parseRefId(value);
            if (predecessorId == goalId) {
                throw invalidReference("目标不能作为自身的前置目标");
            }
            if (!proposed.add(new GoalPrecedence(predecessorId, goalId))) {
                throw invalidReference("前置目标不能重复");
            }
        }
        if (proposed.equals(previous)) {
            return false;
        }
        if (goal.archivedAt() != null) {
            throw archivedPrecedenceConflict(goal);
        }
        List<GoalPrecedence> added = proposed.stream().filter(edge -> !previous.contains(edge)).toList();
        List<GoalPrecedence> removed = previous.stream().filter(edge -> !proposed.contains(edge)).toList();
        Set<Long> changedPredecessors = new HashSet<>();
        added.forEach(edge -> changedPredecessors.add(edge.predecessorGoalId()));
        removed.forEach(edge -> changedPredecessors.add(edge.predecessorGoalId()));
        List<GoalRecord> changedGoals = attributionMapper.goals(changedPredecessors.toString());
        if (changedGoals.size() != changedPredecessors.size()) {
            throw invalidReference("未找到前置目标");
        }
        changedGoals.stream().filter(row -> row.archivedAt() != null).findFirst().ifPresent(row -> {
            throw archivedPrecedenceConflict(requireGoal(row.id()));
        });
        List<GoalPrecedence> edges = new ArrayList<>(existing);
        edges.removeAll(previous);
        edges.addAll(proposed);
        DependencyGraph<Long> graph = GoalAttributionService.goalGraph(edges);
        graph.cycle().ifPresent(path -> {
            GraphViolation violation = new GraphViolation(GraphViolation.Relation.GOAL_PRECEDENCE,
                GraphViolation.Kind.CYCLE, path.stream().map(String::valueOf).toList());
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
                "目标先后关系存在环", problem -> problem.setGraphViolation(violation));
        });
        if (!added.isEmpty() && effectiveStatus(goal) == Goal.Status.COMPLETED) {
            Set<Long> addedPredecessors = added.stream().map(GoalPrecedence::predecessorGoalId)
                .collect(Collectors.toSet());
            Map<Long, GoalRow> rows = attribution.references(addedPredecessors, List.of(), edges).goals();
            if (added.stream().anyMatch(edge -> {
                GoalRow predecessor = rows.get(edge.predecessorGoalId());
                return !predecessor.status().satisfiesPrecedence() || !predecessor.unmetPredecessorGoals().isEmpty();
            })) {
                throw invalidReference("不能为已完成的目标新增未满足的前置目标");
            }
        }
        removed.forEach(mapper::deleteGoalPrecedence);
        added.forEach(mapper::insertGoalPrecedence);
        if (!added.isEmpty()) {
            crossLayerDependencies.validate();
        }
        return true;
    }

    private BusinessException archivedPrecedenceConflict(Goal goal) {
        Goal.Status status = effectiveStatus(goal);
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
            "不能修改已归档目标的先后关系", problem -> problem.setCurrentStatus(status.name()));
    }

    private GoalDetailVO detailAt(long id, LocalDate today) {
        Goal goal = requireGoal(id);
        List<Phase> phases = mapper.phases(id);
        List<PhasePrecedence> edges = mapper.precedences(id);
        Map<Long, PhaseTaskCount> counts = phaseTaskCounts(phases.stream().map(Phase::id).toList());
        GoalRow row = attribution.references(Set.of(id), Set.of()).goals().get(id);
        List<GoalDependencyTask> todo = taskQuery.goalDependencyTasks(Set.of(id)).getOrDefault(id, List.of());
        List<GoalTaskDependencyVO> blockers = dependencyBlockers(todo);
        boolean allTodoLocked = !todo.isEmpty() && blockers.size() == todo.size();
        return views.detail(goal, row, today,
            views.phases(goal, phases, edges, counts, phaseBlockers(phases, edges, counts),
                row.unmetPredecessorGoals()),
            goalInvestments(phases, YearMonth.from(today)).get(id), blockers, allTodoLocked);
    }

    private static Map<Long, List<PreviewRefVO>> phaseBlockers(List<Phase> phases, List<PhasePrecedence> edges,
        Map<Long, PhaseTaskCount> counts) {
        DependencyGraph<Long> graph = GoalAttributionService.phaseGraph(edges);
        Map<Long, Phase> phaseById = phases.stream().collect(Collectors.toMap(Phase::id, Function.identity()));
        return phases.stream().collect(Collectors.toMap(Phase::id, phase -> GoalAttributionService
            .unmetPhaseIds(graph, phase.id(), id -> PhaseTaskCount.status(phaseById.get(id), counts.get(id))).stream()
            .map(id -> GoalAttributionService.phaseRef(id, phaseById.get(id).name())).toList()));
    }

    private Map<Long, PhaseTaskCount> phaseTaskCounts(Collection<Long> phaseIds) {
        return phaseIds.isEmpty() ? Map.of() : mapper.phaseTaskCounts(phaseIds.toString()).stream()
            .collect(Collectors.toMap(PhaseTaskCount::phaseId, Function.identity()));
    }

    private Map<Long, Investment> goalInvestments(List<Phase> phases, YearMonth month) {
        if (phases.isEmpty()) {
            return Map.of();
        }
        Map<Long, Long> goalByPhase = phases.stream().collect(Collectors.toMap(Phase::id, Phase::goalId));
        List<PhaseTask> assigned = mapper.phaseTasks(goalByPhase.keySet().toString());
        Map<Long, Investment> actual = execution.investments(assigned.stream().map(PhaseTask::taskId).toList(),
            month.atDay(1), month.plusMonths(1).atDay(1));
        return assigned.stream().filter(row -> actual.containsKey(row.taskId()))
            .collect(Collectors.toMap(row -> goalByPhase.get(row.phaseId()), row -> actual.get(row.taskId()),
                Investment::add));
    }

    private Goal requireGoal(long id) {
        Goal goal = mapper.selectActiveById(id);
        if (goal == null) {
            throw notFound("未找到目标");
        }
        return goal;
    }

    private Goal requireMutableGoal(long id) {
        Goal goal = requireGoal(id);
        if (goal.status() == Goal.Status.CANCELLED) {
            throw goalConflict(Goal.Status.CANCELLED);
        }
        if (goal.archivedAt() != null) {
            throw goalConflict(effectiveStatus(goal));
        }
        return goal;
    }

    private void requireEditableChildren(Goal goal) {
        if (goal.status() == Goal.Status.CANCELLED || goal.archivedAt() != null) {
            throw goalConflict(effectiveStatus(goal));
        }
    }

    private Goal.Status effectiveStatus(Goal goal) {
        if (goal.status() != Goal.Status.ACTIVE) {
            return goal.status();
        }
        List<Phase> activePhases = mapper.phases(goal.id()).stream()
            .filter(phase -> phase.status() != Phase.Status.CANCELLED).toList();
        if (activePhases.isEmpty()) {
            return goal.status();
        }
        Map<Long, PhaseTaskCount> counts = phaseTaskCounts(activePhases.stream().map(Phase::id).toList());
        boolean completed = activePhases.stream()
            .allMatch(phase -> PhaseTaskCount.status(phase, counts.get(phase.id())) == Phase.Status.COMPLETED);
        return completed ? Goal.Status.COMPLETED : goal.status();
    }

    private long requireUniqueEditedTask(Goal goal, String value, Set<Long> changed) {
        long id = parseRefId(value);
        if (!changed.add(id)) {
            throw invalidReference("同一组路线修改不可重复编辑或取消同一任务");
        }
        requireRouteTask(goal, id);
        return id;
    }

    private RouteTaskFacts requireRouteTask(Goal goal, long id) {
        RouteTaskFacts task = taskQuery.routeTask(id);
        if (!Objects.equals(task.goalId(), goal.id())) {
            throw invalidReference("所选任务不归属本路线的目标");
        }
        return task;
    }

    private long reserve(String ref, Set<String> seen, Map<String, Long> mapped) {
        if (!seen.add(ref)) {
            throw invalidReference("clientRef 在同一请求中必须唯一");
        }
        long id = nextId(ref);
        mapped.put(ref, id);
        return id;
    }

    private void allocate(Map<String, IdMappingVO> refs, String ref, Type type) {
        if (refs.containsKey(ref)) {
            throw invalidReference("clientRef 在同一请求中必须唯一");
        }
        refs.put(ref, new IdMappingVO(ref, type, Long.toString(nextId(ref))));
    }

    private long nextId(Object resource) {
        return identifiers.nextId(resource).longValue();
    }

    private static List<GoalTaskDependencyVO> dependencyBlockers(List<GoalDependencyTask> todo) {
        return todo.stream().filter(task -> !task.unmetPredecessors().isEmpty()
            || !task.unmetPredecessorPhases().isEmpty() || !task.unmetPredecessorGoals().isEmpty())
            .map(task -> new GoalTaskDependencyVO(task.task(), task.unmetPredecessors(), task.unmetPredecessorPhases(),
                task.unmetPredecessorGoals()))
            .toList();
    }

    private static Comparator<GoalListItemVO> order(GoalListQueryDTO.Sort sort) {
        Comparator<GoalListItemVO> byDeadline = Comparator.comparing(GoalListItemVO::deadlineDate,
            Comparator.nullsLast(Comparator.naturalOrder()));
        return switch (sort) {
            case PRIORITY -> Comparator.comparing(GoalListItemVO::priority).thenComparing(byDeadline);
            case DEADLINE -> byDeadline;
            case UPDATED_AT -> Comparator.comparing(GoalListItemVO::updatedAt).reversed();
            case CREATED_AT -> Comparator.comparing(GoalListItemVO::createdAt).reversed();
            case INVESTMENT -> Comparator.comparing(GoalListItemVO::totalInvestmentSeconds,
                Comparator.nullsLast(Comparator.reverseOrder()));
            case NAME -> Comparator.comparing(GoalListItemVO::name, String.CASE_INSENSITIVE_ORDER);
        };
    }

    private static CreateTaskDTO taskInput(CreateGoalTaskDTO task, Map<String, IdMappingVO> refs) {
        if (task.parentRef() != null && task.parentTaskId() != null) {
            throw invalidReference("只能指定 parentRef 或 parentTaskId");
        }
        String parentId = task.parentRef() == null ? task.parentTaskId()
            : Long.toString(resolve(refs, task.parentRef(), Type.TASK));
        List<CreateTaskDependencyDTO> dependencies = task.dependencies().stream().map(dependency -> {
            if ((dependency.taskRef() == null) == (dependency.taskId() == null)) {
                throw invalidReference("依赖需指定一个 taskRef 或 taskId");
            }
            String targetId = dependency.taskRef() == null ? dependency.taskId()
                : Long.toString(resolve(refs, dependency.taskRef(), Type.TASK));
            return new CreateTaskDependencyDTO(targetId, dependency.unmetReason());
        }).toList();
        String phaseId = Long.toString(resolve(refs, task.phaseRef(), Type.PHASE));
        return new CreateTaskDTO(task.name(), task.description(), task.activityTagId(), task.priority(),
            task.dueDate(), task.estimatedMinutes(), task.completionCriteria(), task.executionScope(), task.materials(),
            task.steps(), task.needsReview(), parentId, dependencies, phaseId);
    }

    private static List<PhasePrecedence> predecessors(Phase phase, List<String> ids, Set<Long> allowed) {
        Set<Long> seen = new HashSet<>();
        return ids.stream().map(raw -> {
            long id = parseRefId(raw);
            boolean foreign = !allowed.contains(id) && id != phase.id();
            if (foreign || !seen.add(id)) {
                throw invalidReference("阶段前驱须属于同一目标且不可重复");
            }
            return new PhasePrecedence(phase.goalId(), id, phase.id());
        }).toList();
    }

    private static long resolvePhaseRef(PhaseRefDTO phase, Map<Long, Phase> phases, Map<String, Long> refs) {
        Long id = phase.clientRef() == null ? Long.valueOf(parseRefId(phase.phaseId())) : refs.get(phase.clientRef());
        return requirePhase(id, phases).id();
    }

    private static Phase requirePhase(Long id, Map<Long, Phase> phases) {
        Phase phase = id == null ? null : phases.get(id);
        if (phase == null) {
            throw invalidReference("阶段引用不存在或不属于本目标");
        }
        return phase;
    }

    private static List<Long> parseUniqueIds(List<String> values) {
        List<Long> mapped = values.stream().filter(Objects::nonNull).map(GoalService::parseRefId).sorted().toList();
        if (new HashSet<>(mapped).size() != values.size()) {
            throw invalidReference("阶段标识不可重复");
        }
        return mapped;
    }

    private static long resolve(Map<String, IdMappingVO> refs, String ref, Type type) {
        IdMappingVO mapping = refs.get(ref);
        if (mapping == null || mapping.type() != type) {
            throw invalidReference("无法解析对应类型的 clientRef");
        }
        return Long.parseLong(mapping.id());
    }

    private static long parseRefId(String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw invalidReference("引用标识无效");
        }
    }

    private static boolean present(JsonNullable<String> value) {
        return value != null && value.isPresent();
    }

    private static BusinessException notFound(String message) {
        return new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, message);
    }

    private static BusinessException goalConflict(Goal.Status status) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.GOAL_STATUS_CONFLICT, "目标当前状态不允许此操作",
            problem -> problem.setGoalStatus(status.name()));
    }

    private static BusinessException invalidTransition(String detail) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, detail);
    }

    private static BusinessException invalidReference(String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, detail);
    }

    private static BusinessException deletionBlocked(String message, long taskCount) {
        DeletionBlockerVO blocker = new DeletionBlockerVO(DeletionBlockerVO.Kind.TASK_ATTRIBUTIONS, taskCount, null,
            List.of(), List.of());
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, message,
            problem -> problem.setDeletionBlockers(List.of(blocker)));
    }

    public enum LifecycleAction {
        PAUSE,
        RESUME,
        CANCEL;

        public Goal.Status nextStatus(Goal.Status from) {
            return switch (this) {
                case PAUSE -> from == Goal.Status.ACTIVE ? Goal.Status.PAUSED : invalidGoal(from);
                case RESUME -> from == Goal.Status.PAUSED ? Goal.Status.ACTIVE : invalidGoal(from);
                case CANCEL -> from == Goal.Status.ACTIVE || from == Goal.Status.PAUSED
                    ? Goal.Status.CANCELLED : invalidGoal(from);
            };
        }

        private static Goal.Status invalidGoal(Goal.Status from) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                "目标当前状态不允许此操作", problem -> problem.setCurrentStatus(from.name()));
        }
    }
}
