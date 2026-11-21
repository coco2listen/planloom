package com.planloom.goal.service;

import com.planloom.goal.mapper.RouteDeletionMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.pendingchange.service.PendingChangeDeletionService;
import java.util.List;
import java.util.Set;
import java.util.HashSet;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import tools.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 用目标详情的批量读取标示哪些删除操作需要保留引用或历史。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class RouteDeletionEligibility {
    private final RouteDeletionMapper mapper;
    private final PendingChangeDeletionService pending;
    private final ObjectMapper json;

    /**
     * @param goal 当前目标
     * @param phases 所有阶段
     * @param milestones 所有里程碑
     * @param mcp 是否经由 MCP
     * @return Web 删除操作限制
     */
    public Restrictions forRoute(Goal goal, List<Phase> phases, List<Milestone> milestones, boolean mcp) {
        boolean hasRoute = !phases.isEmpty() || !milestones.isEmpty();
        if (mcp || goal.status() == Goal.Status.CANCELLED || !hasRoute) {
            return new Restrictions(Set.of(), Set.of(), Set.of());
        }
        String phaseIds = phases.stream().map(Phase::id).toList().toString();
        String milestoneIds = milestones.stream().map(Milestone::id).toList().toString();
        List<String> keys = Stream.concat(phases.stream().map(item -> "PHASE:" + item.id()),
            milestones.stream().map(item -> "MILESTONE:" + item.id())).toList();
        List<String> proposals = pending.referencedKeys(json.writeValueAsString(keys));
        Set<Long> historyOrReferences = new HashSet<>(mapper.proved(phaseIds, milestoneIds));
        historyOrReferences.addAll(mapper.accepted(phaseIds, milestoneIds));
        historyOrReferences.addAll(mapper.exitReferenced(milestoneIds));
        mapper.attributed(phaseIds, milestoneIds).forEach(link -> {
            historyOrReferences.add(link.phaseId());
            historyOrReferences.add(link.milestoneId());
        });
        milestones.stream().map(Milestone::phaseId).filter(Objects::nonNull).forEach(historyOrReferences::add);
        phases.stream().filter(RouteDeletionEligibility::phaseHasStatusHistory)
            .map(Phase::id).forEach(historyOrReferences::add);
        milestones.stream().filter(item -> item.achievedAt() != null).map(Milestone::id)
            .forEach(historyOrReferences::add);
        historyOrReferences.remove(null);
        return new Restrictions(Set.copyOf(historyOrReferences), targets(proposals, "PHASE:"),
            targets(proposals, "MILESTONE:"));
    }

    /**
     * @param phase 当前阶段
     * @return 已有推进或验收事实
     */
    public static boolean phaseHasStatusHistory(Phase phase) {
        return phase.status() == Phase.Status.IN_PROGRESS || phase.completedAt() != null
            || phase.skipConfirmedAt() != null;
    }

    private static Set<Long> targets(List<String> keys, String prefix) {
        return keys.stream().filter(key -> key.startsWith(prefix))
            .map(key -> Long.valueOf(key.substring(prefix.length())))
            .collect(Collectors.toUnmodifiableSet());
    }

    /** 一次批量读取中观察到的删除限制。 */
    public record Restrictions(Set<Long> historyOrReferences, Set<Long> pendingPhases, Set<Long> pendingMilestones) {
        /** @return 阶段是否有阻断引用或验收历史 */
        public boolean phaseBlocked(long id) {
            return historyOrReferences.contains(id) || pendingPhases.contains(id);
        }
    }
}
