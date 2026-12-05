package com.planloom.goal.model.entity;

import java.util.List;

public record RouteRevision(List<String> phases, List<Edge> precedences) {
    public static RouteRevision of(List<Phase> phases, List<PhasePrecedence> edges) {
        return fromIds(phases.stream().map(Phase::id).toList(), edges);
    }

    public static RouteRevision fromIds(List<Long> phaseIds, List<PhasePrecedence> edges) {
        return new RouteRevision(phaseIds.stream().map(String::valueOf).toList(),
            edges.stream().map(edge -> new Edge(Long.toString(edge.predecessorPhaseId()),
                Long.toString(edge.successorPhaseId()))).toList());
    }

    public record Edge(String predecessor, String successor) {
    }
}
