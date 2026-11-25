package com.planloom.goal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.mapper.DeletionRecordMapper;
import com.planloom.audit.model.entity.DeletionRecord;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.MilestoneMapper;
import com.planloom.goal.mapper.OutcomeConditionMapper;
import com.planloom.goal.mapper.OutcomeEvidenceMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeCondition;
import com.planloom.goal.model.entity.OutcomeEvidence;
import com.planloom.goal.model.entity.Phase;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * 在生命周期提议的当前事务中批量还原引用名称及删除状态。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@RequiredArgsConstructor
public class GoalLifecycleReferences {
    private final GoalMapper goals;
    private final PhaseMapper phases;
    private final MilestoneMapper milestones;
    private final TaskMapper tasks;
    private final OutcomeConditionMapper conditions;
    private final OutcomeEvidenceMapper evidence;
    private final DeletionRecordMapper deletions;

    /**
     * @param refs 提议保存的引用
     * @return 每个引用当前的显示名称及删除标记
     */
    public List<PreviewRefVO> read(List<PreviewRefVO> refs) {
        Map<RefTargetType, Set<Long>> ids = refs.stream().collect(Collectors.groupingBy(PreviewRefVO::type,
            Collectors.mapping(ref -> Long.valueOf(ref.id()), Collectors.toCollection(HashSet::new))));
        Map<RefTargetType, Map<Long, String>> names = HashMap.newHashMap(6);
        Map<Long, Long> evidenceOwners = load(ids, RefTargetType.OUTCOME_EVIDENCE, evidence::selectByIds,
            OutcomeEvidence::id, OutcomeEvidence::outcomeConditionId);
        ids.computeIfAbsent(RefTargetType.OUTCOME_CONDITION, ignored -> new HashSet<>())
            .addAll(evidenceOwners.values());
        Map<Long, OutcomeCondition> conditionRows = load(ids, RefTargetType.OUTCOME_CONDITION,
            conditions::selectByIds, OutcomeCondition::id, Function.identity());
        Set<Long> phaseIds = ids.computeIfAbsent(RefTargetType.PHASE, ignored -> new HashSet<>());
        conditionRows.values().stream().filter(row -> row.content() == null && row.phaseId() != null)
            .map(OutcomeCondition::phaseId).forEach(phaseIds::add);
        Map<Long, String> phaseNames = load(ids, RefTargetType.PHASE, phases::selectByIds, Phase::id, Phase::name);
        names.put(RefTargetType.PHASE, phaseNames);
        names.put(RefTargetType.GOAL, load(ids, RefTargetType.GOAL, goals::selectByIds, Goal::id, Goal::name));
        names.put(RefTargetType.MILESTONE,
            load(ids, RefTargetType.MILESTONE, milestones::selectByIds, Milestone::id, Milestone::name));
        names.put(RefTargetType.TASK, load(ids, RefTargetType.TASK, tasks::selectByIds, Task::id, Task::name));
        Map<Long, String> conditionNames = HashMap.newHashMap(conditionRows.size());
        conditionRows.forEach((id, row) -> conditionNames.put(id, row.content() != null ? row.content()
            : row.phaseId() == null ? null : phaseNames.get(row.phaseId())));
        names.put(RefTargetType.OUTCOME_CONDITION, conditionNames);
        Map<Long, String> evidenceNames = HashMap.newHashMap(evidenceOwners.size());
        evidenceOwners.forEach((id, owner) -> evidenceNames.put(id, conditionNames.getOrDefault(owner, "成果证明")));
        names.put(RefTargetType.OUTCOME_EVIDENCE, evidenceNames);
        Set<Long> all = refs.stream().map(ref -> Long.valueOf(ref.id())).collect(Collectors.toSet());
        Set<String> removed = all.isEmpty() ? Set.of()
            : deletions.selectList(Wrappers.<DeletionRecord>query().in("entity_id", all).isNull("field_name")).stream()
                .map(row -> row.entityType() + ":" + row.entityId()).collect(Collectors.toSet());
        return refs.stream().map(ref -> new PreviewRefVO(ref.type(), ref.id(),
            names.getOrDefault(ref.type(), Map.of()).get(Long.valueOf(ref.id())),
            removed.contains(ref.type().name() + ":" + ref.id()))).distinct().toList();
    }

    private static <T, V> Map<Long, V> load(Map<RefTargetType, Set<Long>> ids, RefTargetType type,
        Function<Set<Long>, List<T>> query, Function<T, Long> key, Function<T, V> value) {
        Set<Long> selected = ids.getOrDefault(type, Set.of());
        return selected.isEmpty() ? Map.of() : query.apply(selected).stream().collect(Collectors.toMap(key, value));
    }
}
