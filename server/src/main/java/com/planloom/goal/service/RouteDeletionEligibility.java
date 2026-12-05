package com.planloom.goal.service;

import com.planloom.goal.mapper.RouteDeletionMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import java.util.List;
import java.util.Set;
import java.util.HashSet;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class RouteDeletionEligibility {
    private final RouteDeletionMapper mapper;

    public Restrictions forRoute(Goal goal, List<Phase> phases, List<Milestone> milestones) {
        boolean hasRoute = !phases.isEmpty() || !milestones.isEmpty();
        if (goal.status() == Goal.Status.CANCELLED || !hasRoute) {
            return new Restrictions(Set.of());
        }
        String phaseIds = phases.stream().map(Phase::id).toList().toString();
        String milestoneIds = milestones.stream().map(Milestone::id).toList().toString();
        Set<Long> historyOrReferences = new HashSet<>(mapper.proved(phaseIds, milestoneIds));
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
        return new Restrictions(Set.copyOf(historyOrReferences));
    }

    public static boolean phaseHasStatusHistory(Phase phase) {
        return phase.status() == Phase.Status.IN_PROGRESS || phase.completedAt() != null
            || phase.skipConfirmedAt() != null;
    }

    public record Restrictions(Set<Long> historyOrReferences) {
        public boolean phaseBlocked(long id) {
            return historyOrReferences.contains(id);
        }
    }
}
