package com.planloom.goal.service.impl;

import com.planloom.config.ReadSnapshotCache;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.converter.GoalReadConverter.RouteRows;
import com.planloom.goal.service.RouteDeletionEligibility.Restrictions;
import com.planloom.goal.service.RouteDeletionEligibility;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.MilestoneMapper;
import com.planloom.goal.mapper.OutcomeConditionMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.audit.model.enums.HistoryEntityType;
import com.planloom.audit.service.EntityHistoryService;
import com.planloom.goal.model.dto.CreateGoalDTO;
import com.planloom.goal.model.dto.CreateGoalMilestoneDTO;
import com.planloom.goal.model.dto.CreateGoalPhaseDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeCondition;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.entity.RouteRevision;
import com.planloom.goal.model.vo.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.model.vo.GoalListItemVO;
import com.planloom.goal.model.vo.GoalListVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.PhaseVO;
import com.planloom.goal.model.vo.GoalTaskDependencyVO;
import com.planloom.goal.model.vo.IdMappingVO.Type;
import com.planloom.goal.model.vo.IdMappingVO;
import com.planloom.goal.service.GoalService;
import com.planloom.goal.service.PhaseGraphService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.goal.model.dto.CreateGoalTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.TaskAttributionDTO;
import com.planloom.task.model.dto.TaskDependencyDTO;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.GoalDependencyTask;
import com.planloom.task.service.TaskService;
import com.planloom.task.service.TaskService.NestedTask;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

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
    /** 创建目标的幂等操作标识。 */
    private static final String CREATE = "createGoal";
    /** 审计中保存正式标识映射的字段。 */
    private static final String MAPPING_FIELD = "creationMappings";
    /** 分批聚合读取的每批目标数量上限。 */
    private static final int STATS_BATCH_SIZE = 1000;

    private final ReadSnapshotCache<GoalListQueryDTO, GoalListVO> recent;
    private final GoalMapper mapper;
    private final PhaseMapper phaseRows;
    private final MilestoneMapper milestoneRows;
    private final OutcomeConditionMapper conditionRows;
    private final GoalReadConverter views;
    private final EntityHistoryService history;
    private final RouteDeletionEligibility eligibility;
    private final PhaseGraphService graphs;
    private final TaskService tasks;
    private final TaskQueryService taskQuery;
    private final AuditService audit;
    private final BusinessDayService businessDays;
    private final IdentifierGenerator identifiers;
    private final ObjectMapper json;
    private final Clock clock;
    private final PendingChangeService pendingChanges;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalCreatedVO create(CreateGoalDTO input, String key) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        Replay<GoalCreatedVO> replay = audit.replay(key, CREATE, true, input, null,
            record -> new GoalCreatedVO(detailAt(record.resourceId(), true, today), json.readValue(
                mapper.creationMappings(record.operationId()), new TypeReference<List<IdMappingVO>>() {})));
        if (replay != null) {
            return replay.body();
        }

        long goalId = nextId(input);
        long time = now.toEpochMilli();
        Map<String, IdMappingVO> refs = new LinkedHashMap<>();
        input.phases().forEach(phase -> allocate(refs, phase.clientRef(), Type.PHASE));
        input.milestones().forEach(milestone -> allocate(refs, milestone.clientRef(), Type.MILESTONE));

        input.tasks().forEach(task -> allocate(refs, task.clientRef(), Type.TASK));

        Goal goal = new Goal(goalId, input.name(), input.description(), input.currentLevel(), input.expectedOutcome(),
            input.completionCriteria(), input.deadlineDate(), input.resourceLimits(),
            Objects.requireNonNullElse(input.priority(), Goal.Priority.MEDIUM), Goal.Status.ACTIVE, null, 0, time,
            time, null, input.nature(), input.progressNote(), Boolean.TRUE.equals(input.recentFocus()));
        mapper.insert(goal);
        long operation = audit.operation(CREATE, true, now);
        recordGoalFields(operation, goal);

        insertPhases(input.phases(), refs, goalId, operation, time);
        insertMilestonesAndConditions(input, refs, goalId, operation, time);

        if (!input.tasks().isEmpty()) {
            List<NestedTask> nested = input.tasks().stream()
                .map(task -> new NestedTask(resolve(refs, task.clientRef(), Type.TASK), taskInput(task, goalId, refs)))
                .toList();
            tasks.createNested(nested, operation, now);
        }

        List<IdMappingVO> mappings = List.copyOf(refs.values());
        audit.initialRevision(operation, "GOAL", goalId, MAPPING_FIELD, mappings);
        audit.record(key, CREATE, true, input, null, 201, "GOAL", goalId, operation, now);
        return new GoalCreatedVO(detailAt(goalId, true, today), mappings);
    }

    private void insertPhases(List<CreateGoalPhaseDTO> requestedPhases, Map<String, IdMappingVO> refs, long goalId,
        long operation, long time) {
        List<Phase> phases = new ArrayList<>(requestedPhases.size());
        List<PhasePrecedence> edges = new ArrayList<>();
        for (CreateGoalPhaseDTO inputPhase : requestedPhases) {
            long id = resolve(refs, inputPhase.clientRef(), Type.PHASE);
            Phase phase = new Phase(id, goalId, inputPhase.name(), inputPhase.description(), Phase.Status.NOT_STARTED,
                null, null, phases.size(), 0, time, time);
            phases.add(phase);
            phaseRows.insert(phase);
            audit.initialRevision(operation, "PHASE", id, "name", phase.name());
            audit.initialRevision(operation, "PHASE", id, "description", phase.description());
            audit.initialRevision(operation, "PHASE", id, "status", phase.status());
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
        if (!phases.isEmpty()) {
            audit.initialRevision(operation, "GOAL", goalId, "route", RouteRevision.of(phases, edges));
        }
    }

    private void insertMilestonesAndConditions(CreateGoalDTO input, Map<String, IdMappingVO> refs, long goalId,
        long operation, long time) {
        Map<Long, Long> milestonePhases = HashMap.newHashMap(input.milestones().size());
        for (CreateGoalMilestoneDTO inputMilestone : input.milestones()) {
            long id = resolve(refs, inputMilestone.clientRef(), Type.MILESTONE);
            Long phaseId = optionalRef(refs, inputMilestone.phaseRef(), Type.PHASE);
            milestoneRows.insert(new Milestone(id, goalId, phaseId, inputMilestone.name(),
                inputMilestone.description(), inputMilestone.expectedDate(), Milestone.Status.NOT_ACHIEVED,
                null, 0, time, time));
            milestonePhases.put(id, phaseId);
            audit.initialRevision(operation, "MILESTONE", id, "name", inputMilestone.name());
            audit.initialRevision(operation, "MILESTONE", id, "description", inputMilestone.description());
            audit.initialRevision(operation, "MILESTONE", id, "status", Milestone.Status.NOT_ACHIEVED);
            audit.initialRevision(operation, "MILESTONE", id, "phase", phaseId == null ? null : Long.toString(phaseId));
            audit.initialRevision(operation, "MILESTONE", id, "expectedDate", inputMilestone.expectedDate());

            int order = 0;
            for (CreateGoalMilestoneDTO.ConditionDTO condition : inputMilestone.conditions()) {
                if (condition.referencedMilestoneId() != null) {
                    throw invalidReference("只有阶段退出条件可以引用该阶段的里程碑");
                }
                insertCondition(operation, id, null, condition.content(), null, order++, time);
            }
        }
        for (CreateGoalPhaseDTO phase : input.phases()) {
            long phaseId = resolve(refs, phase.clientRef(), Type.PHASE);
            int order = 0;
            for (CreateGoalPhaseDTO.ExitConditionDTO condition : phase.exitConditions()) {
                Long milestoneId = optionalRef(refs, condition.referencedMilestoneRef(), Type.MILESTONE);
                if (milestoneId != null && !Objects.equals(milestonePhases.get(milestoneId), phaseId)) {
                    throw invalidReference("阶段退出条件只能引用本阶段的里程碑");
                }
                insertCondition(operation, null, phaseId, condition.content(), milestoneId, order++, time);
            }
        }
    }

    @Override
    public GoalDetailVO detail(long id, boolean mcp) {
        Instant now = clock.instant();
        return detailAt(id, mcp, businessDays.currentDate(now));
    }

    @Override
    public MilestoneVO milestone(long goal, long milestone, boolean mcp) {
        Goal owner = requireReadableGoal(goal);
        Milestone row = milestoneRows.selectById(milestone);
        if (row == null || row.goalId() != goal) {
            throw new NoSuchElementException();
        }
        // 已有数据库可能在阶段和里程碑表内使用相同数字，保留批量限制中的历史匹配。
        Phase matchingPhase = mcp ? null : phaseRows.selectById(milestone);
        Restrictions deletion = matchingPhase != null && matchingPhase.goalId() == goal
            ? eligibility.forRoute(owner, List.of(matchingPhase),
                Stream.concat(Stream.of(row), mapper.milestones(goal, milestone).stream())
                    .distinct().toList(),
                false)
            : eligibility.forRoute(owner, List.of(), List.of(row), mcp);
        return views.route(owner, mcp, routeRows(goal, List.of(), List.of(), List.of(row), milestone, deletion, false))
            .milestones().getFirst();
    }

    @Override
    public PhaseVO phase(long goal, long phase, boolean mcp) {
        Goal owner = requireReadableGoal(goal);
        Phase row = phaseRows.selectById(phase);
        if (row == null || row.goalId() != goal) {
            throw new NoSuchElementException();
        }
        List<Milestone> attached = mapper.milestones(goal, phase);
        Milestone matchingMilestone = mcp ? null : milestoneRows.selectById(phase);
        List<Milestone> restrictionScope = matchingMilestone != null && matchingMilestone.goalId() == goal
            ? Stream.concat(attached.stream(), Stream.of(matchingMilestone)).distinct().toList() : attached;
        Restrictions deletion = eligibility.forRoute(owner, List.of(row), restrictionScope, mcp);
        return views.route(owner, mcp, routeRows(goal, List.of(row), mapper.precedences(goal, phase), attached,
            null, deletion, true)).phases().getFirst();
    }

    private RouteRows routeRows(long goal, List<Phase> phases, List<PhasePrecedence> edges, List<Milestone> milestones,
        Long milestone, Restrictions deletion, boolean phaseOnly) {
        List<GoalMapper.ConditionRow> conditions = mapper.conditions(phases.stream().map(Phase::id).toList(),
            phaseOnly ? List.of() : milestones.stream().map(Milestone::id).toList());
        List<GoalMapper.EvidenceTaskRow> tasks =
            mapper.evidenceTasks(conditions.stream().map(GoalMapper.ConditionRow::taskId)
                .filter(Objects::nonNull).distinct().toList());
        List<Long> achieved = phaseOnly ? List.of() : milestones.stream()
            .filter(item -> item.status() == Milestone.Status.ACHIEVED).map(Milestone::id).toList();
        Map<Long, Milestone> references =
            milestones.stream().collect(Collectors.toMap(Milestone::id, Function.identity()));
        if (phaseOnly || milestone != null) {
            // 局部读取也按完整目标视图的范围解释不符合阶段外键的既存引用。
            List<Long> missing = conditions.stream().map(GoalMapper.ConditionRow::referencedMilestoneId)
                .filter(Objects::nonNull).filter(id -> !references.containsKey(id)).distinct().toList();
            if (!missing.isEmpty()) {
                mapper.evidenceMilestones(missing).stream().filter(row -> row.goalId() == goal)
                    .forEach(row -> references.put(row.id(), row));
            }
        }
        return new RouteRows(phases, edges, milestones, references, conditions, tasks,
            phaseOnly ? List.of() : mapper.milestoneTaskCounts(goal, milestone),
            achieved.isEmpty() ? Set.of() : Set.copyOf(mapper.milestonesWithEvidenceEditsAfterAchievement(achieved)),
            deletion, phaseOnly);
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
        return recent.read(today, filters, () -> list(filters, today));
    }

    private GoalListVO list(GoalListQueryDTO filters, LocalDate today) {
        YearMonth month = YearMonth.from(today);
        List<Goal> goals = mapper.list(filters, today, today.plusDays(6));
        if (filters.q() != null) {
            String name = filters.q().toLowerCase(Locale.ROOT);
            goals = goals.stream().filter(goal -> goal.name().toLowerCase(Locale.ROOT).contains(name)).toList();
        }
        Map<Long, GoalMapper.GoalStatsRow> stats = HashMap.newHashMap(goals.size());
        for (int start = 0; start < goals.size(); start += STATS_BATCH_SIZE) {
            List<Long> ids =
                goals.subList(start, Math.min(start + STATS_BATCH_SIZE, goals.size())).stream().map(Goal::id).toList();
            stats.putAll(stats(ids, month));
        }
        Map<Long, List<GoalDependencyTask>> taskDependencies = filters.includeDependencyBlockers()
            ? taskQuery.goalDependencyTasks(goals.stream().map(Goal::id).collect(Collectors.toSet())) : Map.of();
        List<GoalListItemVO> items = goals.stream()
            .map(goal -> views.item(goal, stats.get(goal.id()), today, filters.includeDependencyBlockers()
                ? dependencyBlockers(taskDependencies.getOrDefault(goal.id(), List.of())) : null))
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

    private GoalDetailVO detailAt(long id, boolean mcp, LocalDate today) {
        Goal goal = requireReadableGoal(id);
        YearMonth month = YearMonth.from(today);
        List<Phase> phases = mapper.phases(id);
        List<Milestone> milestones = mapper.milestones(id);
        RouteRows route = routeRows(id, phases, mapper.precedences(id), milestones, null,
            eligibility.forRoute(goal, phases, milestones, mcp), false);
        GoalMapper.GoalStatsRow aggregate = stats(List.of(id), month).get(id);
        return views.detail(goal, today, mcp, mapper.statusChangedAt(id), route, aggregate,
            history.recent(HistoryEntityType.GOAL, id),
            aggregate.pending() ? pendingChanges.forGoal(id, mcp) : List.of());
    }

    private Map<Long, GoalMapper.GoalStatsRow> stats(List<Long> ids, YearMonth month) {
        String idsJson = ids.toString();
        Map<Long, GoalMapper.CountsRow> tasks = mapper.taskCounts(idsJson).stream()
            .collect(Collectors.toMap(GoalMapper.CountsRow::goalId, Function.identity()));
        Map<Long, GoalMapper.CountsRow> milestones = mapper.milestoneCounts(idsJson).stream()
            .collect(Collectors.toMap(GoalMapper.CountsRow::goalId, Function.identity()));
        Map<Long, GoalMapper.InvestmentRow> investment =
            mapper.investment(idsJson, month.atDay(1), month.plusMonths(1).atDay(1)).stream()
                .collect(Collectors.toMap(GoalMapper.InvestmentRow::goalId, Function.identity()));
        Set<Long> pending = Set.copyOf(mapper.pendingGoalIds(idsJson));
        Map<Long, GoalMapper.GoalStatsRow> stats = HashMap.newHashMap(ids.size());
        for (long id : ids) {
            GoalMapper.CountsRow taskCount = tasks.getOrDefault(id, new GoalMapper.CountsRow(id, 0, 0));
            GoalMapper.CountsRow milestoneCount = milestones.getOrDefault(id, new GoalMapper.CountsRow(id, 0, 0));
            GoalMapper.InvestmentRow duration =
                investment.getOrDefault(id, new GoalMapper.InvestmentRow(id, null, null));
            stats.put(id, new GoalMapper.GoalStatsRow(id, taskCount.done(), taskCount.total(), milestoneCount.done(),
                milestoneCount.total(), duration.total(), duration.month(), pending.contains(id)));
        }
        return stats;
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

    private void insertCondition(long operation, Long milestoneId, Long phaseId, String content, Long referencedId,
        int order, long time) {
        long id = nextId(content);
        conditionRows.insert(
            new OutcomeCondition(id, milestoneId, phaseId, content, referencedId, order, 0, time, time));
        audit.initialRevision(operation, "OUTCOME_CONDITION", id, "content", content);
        audit.initialRevision(operation, "OUTCOME_CONDITION", id, "referencedMilestone",
            referencedId == null ? null : Long.toString(referencedId));
    }

    private void recordGoalFields(long operation, Goal goal) {
        audit.initialRevision(operation, "GOAL", goal.id(), "name", goal.name());
        audit.initialRevision(operation, "GOAL", goal.id(), "description", goal.description());
        audit.initialRevision(operation, "GOAL", goal.id(), "currentLevel", goal.currentLevel());
        audit.initialRevision(operation, "GOAL", goal.id(), "expectedOutcome", goal.expectedOutcome());
        audit.initialRevision(operation, "GOAL", goal.id(), "completionCriteria", goal.completionCriteria());
        audit.initialRevision(operation, "GOAL", goal.id(), "deadlineDate", goal.deadlineDate());
        audit.initialRevision(operation, "GOAL", goal.id(), "resourceLimits", goal.resourceLimits());
        audit.initialRevision(operation, "GOAL", goal.id(), "priority", goal.priority());
        audit.initialRevision(operation, "GOAL", goal.id(), "status", goal.status());
        audit.initialRevision(operation, "GOAL", goal.id(), "nature", goal.nature());
        audit.initialRevision(operation, "GOAL", goal.id(), "progressNote", goal.progressNote());
        audit.initialRevision(operation, "GOAL", goal.id(), "recentFocus", goal.recentFocus());
    }

    private static CreateTaskDTO taskInput(CreateGoalTaskDTO task, long goalId, Map<String, IdMappingVO> refs) {
        if (task.parentRef() != null && task.parentTaskId() != null) {
            throw invalidReference("只能指定 parentRef 或 parentTaskId");
        }
        String parentId = task.parentRef() == null ? task.parentTaskId()
            : Long.toString(resolve(refs, task.parentRef(), Type.TASK));
        List<TaskDependencyDTO> dependencies = task.dependencies().stream().map(dependency -> {
            if ((dependency.taskRef() == null) == (dependency.taskId() == null)) {
                throw invalidReference("依赖需指定一个 taskRef 或 taskId");
            }
            String targetId = dependency.taskRef() == null ? dependency.taskId()
                : Long.toString(resolve(refs, dependency.taskRef(), Type.TASK));
            return new TaskDependencyDTO(targetId, dependency.unmetReason());
        }).toList();
        CreateGoalTaskDTO.AttributionDTO attribution = task.attribution();
        List<TaskAttributionDTO> attributions = attribution == null ? List.of() : List.of(new TaskAttributionDTO(
            Long.toString(goalId), refString(refs, attribution.phaseRef(), Type.PHASE),
            refString(refs, attribution.milestoneRef(), Type.MILESTONE)));
        return new CreateTaskDTO(task.name(), task.description(), task.activityTagId(), task.priority(),
            task.dueDate(), task.estimatedMinutes(), task.completionCriteria(), task.executionScope(), task.materials(),
            task.steps(), task.needsReview(), parentId, dependencies, attributions);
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
