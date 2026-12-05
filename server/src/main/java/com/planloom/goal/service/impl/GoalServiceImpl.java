package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.goal.converter.GoalReadConverter.PhaseProgress;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.model.dto.CreateGoalDTO;
import com.planloom.goal.model.dto.CreateGoalPhaseDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.vo.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.model.vo.GoalListItemVO;
import com.planloom.goal.model.vo.GoalListVO;
import com.planloom.goal.model.vo.PhaseVO;
import com.planloom.goal.model.vo.GoalTaskDependencyVO;
import com.planloom.goal.model.vo.IdMappingVO.Type;
import com.planloom.goal.model.vo.IdMappingVO;
import com.planloom.goal.service.GoalService;
import com.planloom.goal.service.PhaseGraphService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.goal.model.dto.CreateGoalTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.CreateTaskDependencyDTO;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.GoalDependencyTask;
import com.planloom.task.service.TaskService;
import com.planloom.task.service.TaskExecutionReadService;
import com.planloom.task.service.TaskExecutionReadService.Investment;
import com.planloom.goal.mapper.GoalMapper.PhaseTask;
import java.time.YearMonth;
import com.planloom.task.service.TaskService.NestedTask;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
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
 * 保存初始目标路线并按当前业务时刻读取目标。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GoalServiceImpl implements GoalService {
    /** 分批聚合读取的每批目标数量上限。 */
    private static final int STATS_BATCH_SIZE = 1000;

    private final GoalMapper mapper;
    private final PhaseMapper phaseRows;
    private final GoalReadConverter views;
    private final PhaseGraphService graphs;
    private final TaskService tasks;
    private final TaskExecutionReadService execution;
    private final TaskQueryService taskQuery;
    private final BusinessDayService businessDays;
    private final IdentifierGenerator identifiers;
    private final Clock clock;

    @Override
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

        insertPhases(input.phases(), refs, goalId, time);

        if (!input.tasks().isEmpty()) {
            List<NestedTask> nested = input.tasks().stream()
                .map(task -> new NestedTask(resolve(refs, task.clientRef(), Type.TASK), taskInput(task, refs)))
                .toList();
            tasks.createNested(nested, now);
        }

        List<IdMappingVO> mappings = List.copyOf(refs.values());

        return new GoalCreatedVO(detailAt(goalId, today), mappings);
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
        graphs.addPrecedences(goalId, edges);
    }

    @Override
    public GoalDetailVO detail(long id) {
        Instant now = clock.instant();
        return detailAt(id, businessDays.currentDate(now));
    }

    @Override
    public PhaseVO phase(long goal, long phase) {
        Goal owner = requireReadableGoal(goal);
        Phase row = phaseRows.selectById(phase);
        if (row == null || row.goalId() != goal) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到阶段");
        }
        return views.phases(owner, List.of(row), mapper.precedences(goal, phase),
            phaseTaskCounts(List.of(phase))).getFirst();
    }

    private Map<Long, GoalMapper.PhaseTaskCount> phaseTaskCounts(List<Long> phases) {
        return phases.isEmpty() ? Map.of() : mapper.phaseTaskCounts(phases.toString()).stream()
            .collect(Collectors.toMap(GoalMapper.PhaseTaskCount::phaseId, Function.identity()));
    }

    private Goal requireReadableGoal(long id) {
        Goal goal = mapper.selectActiveById(id);
        if (goal == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到目标");
        }
        return goal;
    }

    @Override
    public GoalListVO list(GoalListQueryDTO filters) {
        LocalDate today = businessDays.today();
        return list(filters, today);
    }

    private GoalListVO list(GoalListQueryDTO filters, LocalDate today) {
        List<Goal> goals = mapper.list(filters, today, today.plusDays(6));
        if (filters.q() != null) {
            String name = filters.q().toLowerCase(Locale.ROOT);
            goals = goals.stream().filter(goal -> goal.name().toLowerCase(Locale.ROOT).contains(name)).toList();
        }
        List<Phase> phases = goals.isEmpty() ? List.of()
            : phaseRows.selectList(Wrappers.<Phase>query().apply("goal_id IN (SELECT value FROM json_each({0}))",
                goals.stream().map(Goal::id).toList().toString()));
        Map<Long, List<Phase>> byGoal = phases.stream().collect(Collectors.groupingBy(Phase::goalId));
        Map<Long, GoalMapper.PhaseTaskCount> counts = phaseTaskCounts(phases.stream().map(Phase::id).toList());
        Map<Long, Investment> investments = goalInvestments(phases, YearMonth.from(today));
        Map<Long, List<GoalDependencyTask>> taskDependencies = filters.includeDependencyBlockers()
            ? taskQuery.goalDependencyTasks(goals.stream().map(Goal::id).collect(Collectors.toSet())) : Map.of();
        List<GoalListItemVO> items = goals.stream()
            .map(goal -> {
                PhaseProgress progress = PhaseProgress.from(
                    views.phases(goal, byGoal.getOrDefault(goal.id(), List.of()), List.of(), counts));
                return views.item(goal, progress.status(goal), progress, investments.get(goal.id()), today,
                    filters.includeDependencyBlockers()
                        ? dependencyBlockers(taskDependencies.getOrDefault(goal.id(), List.of())) : null);
            })
            .filter(item -> filters.statuses().isEmpty() || filters.statuses().contains(item.status()))
            .filter(item -> item.deadlineHint() != null || filters.deadline() != GoalListQueryDTO.Deadline.OVERDUE
                && filters.deadline() != GoalListQueryDTO.Deadline.DUE_WITHIN_7_DAYS)
            .sorted(order(filters.sort()).thenComparingLong(item -> Long.parseLong(item.goalId())))
            .toList();
        return new GoalListVO(items, items.size());
    }

    private static List<GoalTaskDependencyVO> dependencyBlockers(List<GoalDependencyTask> todo) {
        if (todo.stream().anyMatch(task -> task.unmetPredecessors().isEmpty())) {
            return List.of();
        }
        return todo.stream().map(task -> new GoalTaskDependencyVO(task.task(), task.unmetPredecessors())).toList();
    }

    private GoalDetailVO detailAt(long id, LocalDate today) {
        Goal goal = requireReadableGoal(id);
        List<Phase> phases = mapper.phases(id);
        return views.detail(goal, today, views.phases(goal, phases, mapper.precedences(id),
            phaseTaskCounts(phases.stream().map(Phase::id).toList())),
            goalInvestments(phases, YearMonth.from(today)).get(id));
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

    private static String refString(Map<String, IdMappingVO> refs, String ref, Type type) {
        return ref == null ? null : Long.toString(resolve(refs, ref, type));
    }

    private void allocate(Map<String, IdMappingVO> refs, String ref, Type type) {
        if (refs.containsKey(ref)) {
            throw invalidReference("clientRef 在同一请求中必须唯一");
        }
        refs.put(ref, new IdMappingVO(ref, type, Long.toString(nextId(ref))));
    }

    private static long resolve(Map<String, IdMappingVO> refs, String ref, Type type) {
        IdMappingVO mapping = refs.get(ref);
        if (mapping == null || mapping.type() != type) {
            throw invalidReference("无法解析对应类型的 clientRef");
        }
        return Long.parseLong(mapping.id());
    }

    private static Long optionalRef(Map<String, IdMappingVO> refs, String ref, Type type) {
        return ref == null ? null : resolve(refs, ref, type);
    }

    private long nextId(Object resource) {
        return identifiers.nextId(resource).longValue();
    }

    private static BusinessException invalidReference(String message) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, message);
    }

}
