package com.planloom.pendingchange.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.mapper.DeletionRecordMapper;
import com.planloom.audit.model.entity.DeletionRecord;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.MilestoneMapper;
import com.planloom.goal.mapper.OutcomeConditionMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeCondition;
import com.planloom.goal.model.entity.Phase;
import com.planloom.pendingchange.mapper.PendingChangeMapper;
import com.planloom.pendingchange.model.entity.PendingChange;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.model.entity.Rule;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 在待确认变更的事务中批读主目标、删除元数据和已绑定版本。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@RequiredArgsConstructor
public class PendingChangeObservations {
    private final PendingChangeMapper pending;
    private final GoalMapper goals;
    private final MilestoneMapper milestones;
    private final PhaseMapper phases;
    private final OutcomeConditionMapper conditions;
    private final TaskMapper tasks;
    private final RuleMapper rules;
    private final DeletionRecordMapper deletions;
    private final ObjectMapper json;

    /** 当前主目标、归属及版本校验所需的状态。 */
    public record Observation(String name, Long goalId, boolean deleted, Long supersededById,
        boolean stale, String goalStatus) {
    }

    /**
     * @param goalId 所属目标
     * @return 仍存在和已永久删除的里程碑标识的 JSON 数组
     */
    public String milestoneScope(long goalId) {
        List<Long> scope = new ArrayList<>(milestones.<Long>selectObjs(
            Wrappers.<Milestone>query().select("id").eq("goal_id", goalId)));
        scope.addAll(deletions.<Long>selectObjs(Wrappers.<DeletionRecord>query().select("entity_id")
            .eq("entity_type", "MILESTONE").eq("owner_entity_type", "GOAL").eq("owner_entity_id", goalId)
            .isNull("field_name")));
        return json.writeValueAsString(scope);
    }

    /**
     * @param changes 要观察的提议
     * @return 按提议标识组织的当前事实
     */
    public Map<Long, Observation> read(List<PendingChange> changes) {
        Inputs inputs = collect(changes);
        Map<String, Set<Long>> ids = inputs.ids();
        Map<Long, Milestone> milestoneRows = load(ids, "MILESTONE", milestones::selectByIds, Milestone::id);
        milestoneRows.values().forEach(item -> add(ids, "GOAL", item.goalId()));
        Map<Long, Goal> goalRows = load(ids, "GOAL", goals::selectByIds, Goal::id);
        Map<Long, Task> taskRows = load(ids, "TASK", tasks::selectByIds, Task::id);
        Map<Long, Rule> ruleRows = load(ids, "RULE", rules::selectByIds, Rule::id);
        Map<Long, Phase> phaseRows = load(ids, "PHASE", phases::selectByIds, Phase::id);
        Map<Long, OutcomeCondition> conditionRows = load(ids, "OUTCOME_CONDITION", conditions::selectByIds,
            OutcomeCondition::id);
        Map<Long, Long> switchVersions = inputs.switchGoals().isEmpty() ? Map.of()
            : goals.switchBasisVersions(List.copyOf(inputs.switchGoals())).stream()
                .collect(Collectors.toMap(GoalMapper.SwitchBasis::id, GoalMapper.SwitchBasis::version));
        Map<String, DeletionRecord> removed = inputs.targetIds().isEmpty() ? Map.of()
            : deletions.selectList(Wrappers.<DeletionRecord>query().in("entity_id", inputs.targetIds())
                .isNull("field_name")).stream().collect(Collectors.toMap(
                    item -> key(item.entityType(), item.entityId()), Function.identity()));
        Map<Long, Long> replacements =
            pending.superseding(json.writeValueAsString(changes.stream().map(PendingChange::id).toList())).stream()
                .collect(Collectors.toMap(PendingChangeMapper.Superseding::original,
                    PendingChangeMapper.Superseding::replacement));

        int boundCount = ids.values().stream().mapToInt(Set::size).sum();
        Map<String, Long> versions = HashMap.newHashMap(boundCount);
        goalRows.forEach((id, value) -> versions.put(key("GOAL", id), value.version()));
        milestoneRows.forEach((id, value) -> versions.put(key("MILESTONE", id), value.version()));
        taskRows.forEach((id, value) -> versions.put(key("TASK", id), value.version()));
        ruleRows.forEach((id, value) -> versions.put(key("RULE", id), value.version()));
        phaseRows.forEach((id, value) -> versions.put(key("PHASE", id), value.version()));
        conditionRows.forEach((id, value) -> versions.put(key("OUTCOME_CONDITION", id), value.version()));

        Subjects subjects = new Subjects(goalRows, milestoneRows, taskRows, ruleRows);
        Map<Long, Observation> observed = HashMap.newHashMap(changes.size());
        for (PendingChange change : changes) {
            Target target = target(change, subjects);
            Long goalId = target.goalId();
            Goal parent = goalId == null ? null : goalRows.get(goalId);
            Goal.Status goalStatus = parent == null ? null : parent.status();
            DeletionRecord deleted = removed.get(key(change.targetType().name(), change.targetId()));
            if (goalId == null && deleted != null && "GOAL".equals(deleted.ownerEntityType())) {
                goalId = deleted.ownerEntityId();
            }
            boolean outdated = change.status() == PendingChangeStatus.PENDING
                && (target.cancelled() || goalStatus == Goal.Status.CANCELLED || deleted != null
                    || scopeChanged(inputs.scopes().getOrDefault(change.id(), List.of()), goalRows)
                    || bindingChanged(change.changeType(), inputs.bound().getOrDefault(change.id(), List.of()),
                        versions, switchVersions));
            observed.put(change.id(), new Observation(target.name(), goalId, deleted != null,
                replacements.get(change.id()), outdated, goalStatus == null ? null : goalStatus.name()));
        }
        return observed;
    }

    private Inputs collect(List<PendingChange> changes) {
        Map<String, Set<Long>> ids = HashMap.newHashMap(changes.size());
        Set<Long> targetIds = new HashSet<>();
        Set<Long> switchGoals = new HashSet<>();
        Map<Long, List<Bound>> boundByChange = HashMap.newHashMap(changes.size());
        Map<Long, List<ScopedGoal>> scopesByChange = HashMap.newHashMap(changes.size());
        for (PendingChange change : changes) {
            if (change.targetId() != null) {
                add(ids, change.targetType().name(), change.targetId());
                targetIds.add(change.targetId());
            }
            if (change.status() != PendingChangeStatus.PENDING) {
                continue;
            }
            List<Bound> bound = json.readTree(change.boundVersions()).propertyStream().map(entry -> {
                String[] key = entry.getKey().split(":", 2);
                return new Bound(key[0], Long.parseLong(key[1]), entry.getValue().asLong());
            }).toList();
            bound.forEach(item -> add(ids, item.type(), item.id()));
            if (change.changeType() == PendingChangeType.PHASE_SWITCH) {
                bound.stream().filter(item -> "GOAL".equals(item.type())).map(Bound::id).forEach(switchGoals::add);
            }
            boundByChange.put(change.id(), bound);
            if (change.targetType() == PendingChangeTargetType.RULE) {
                List<ScopedGoal> scope = ruleScope(change);
                scope.forEach(item -> add(ids, "GOAL", item.id()));
                scopesByChange.put(change.id(), scope);
            }
        }

        return new Inputs(ids, targetIds, switchGoals, boundByChange, scopesByChange);
    }

    private Target target(PendingChange change, Subjects subjects) {
        Long id = change.targetId();
        return switch (change.targetType()) {
            case GOAL -> {
                Goal row = subjects.goals().get(id);
                yield new Target(row == null ? null : row.name(), id, false);
            }
            case MILESTONE -> {
                Milestone row = subjects.milestones().get(id);
                yield row == null ? new Target(null, null, false)
                    : new Target(row.name(), row.goalId(), row.status() == Milestone.Status.CANCELLED);
            }
            case TASK -> {
                Task row = subjects.tasks().get(id);
                yield new Target(row == null ? null : row.name(), null, false);
            }
            case RULE -> {
                Rule row = id == null ? null : subjects.rules().get(id);
                String name = row == null ? json.readTree(change.payload()).path("body").asString(null) : row.body();
                yield new Target(name, null, false);
            }
        };
    }

    private static boolean scopeChanged(List<ScopedGoal> scopes, Map<Long, Goal> goals) {
        return scopes.stream().anyMatch(scope -> {
            Goal row = goals.get(scope.id());
            return !Objects.equals(scope.status(), row == null ? null : row.status().name());
        });
    }

    private static boolean bindingChanged(PendingChangeType type, List<Bound> bound, Map<String, Long> versions,
        Map<Long, Long> switchVersions) {
        return bound.stream().anyMatch(item -> {
            Long version = "GOAL".equals(item.type()) && type == PendingChangeType.PHASE_SWITCH
                ? Long.valueOf(switchVersions.getOrDefault(item.id(), 0L))
                : versions.get(key(item.type(), item.id()));
            return !Objects.equals(version, item.version());
        });
    }

    private record Inputs(Map<String, Set<Long>> ids, Set<Long> targetIds, Set<Long> switchGoals,
        Map<Long, List<Bound>> bound, Map<Long, List<ScopedGoal>> scopes) {
    }

    private record Subjects(Map<Long, Goal> goals, Map<Long, Milestone> milestones, Map<Long, Task> tasks,
        Map<Long, Rule> rules) {
    }

    private record Target(String name, Long goalId, boolean cancelled) {
    }

    private List<ScopedGoal> ruleScope(PendingChange change) {
        String path = switch (change.changeType()) {
            case RULE_CREATE -> "/ruleCreate/scope/goals";
            case RULE_SCOPE_CHANGE -> "/ruleScopeChange/after/goals";
            case RULE_DISABLE -> "/ruleDisable/scopeAfter/goals";
            case RULE_ENABLE -> "/ruleEnable/scopeAfter/goals";
            default -> throw new IllegalStateException("未知的规则提议类型");
        };
        List<ScopedGoal> scope = new ArrayList<>();
        for (JsonNode row : json.readTree(change.preview()).at(path)) {
            scope.add(new ScopedGoal(row.at("/goal/id").asLong(), row.path("status").asString(null)));
        }
        return scope;
    }

    private static String key(String type, Long id) {
        return type + ":" + id;
    }

    private static void add(Map<String, Set<Long>> ids, String type, long id) {
        ids.computeIfAbsent(type, ignored -> new HashSet<>()).add(id);
    }

    private static <T> Map<Long, T> load(Map<String, Set<Long>> ids, String type, Function<List<Long>, List<T>> query,
        Function<T, Long> key) {
        Set<Long> selected = ids.getOrDefault(type, Set.of());
        return selected.isEmpty() ? Map.of() : query.apply(List.copyOf(selected)).stream()
            .collect(Collectors.toMap(key, Function.identity()));
    }

    private record Bound(String type, long id, long version) {
    }

    private record ScopedGoal(long id, String status) {
    }
}
