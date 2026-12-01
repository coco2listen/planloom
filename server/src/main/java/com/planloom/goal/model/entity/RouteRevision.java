package com.planloom.goal.model.entity;

import java.util.List;

/**
 * 路线字段修订中的阶段与先后关系，只保存标识。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RouteRevision(List<String> phases, List<Edge> precedences) {
    /**
     * @param phases 当前阶段
     * @param edges 先后关系
     * @return 可用于审计的路线字段
     */
    public static RouteRevision of(List<Phase> phases, List<PhasePrecedence> edges) {
        return fromIds(phases.stream().map(Phase::id).toList(), edges);
    }

    /** 按调用方提供的顺序保留阶段及关系。 */
    public static RouteRevision fromIds(List<Long> phaseIds, List<PhasePrecedence> edges) {
        return new RouteRevision(phaseIds.stream().map(String::valueOf).toList(),
            edges.stream().map(edge -> new Edge(Long.toString(edge.predecessorPhaseId()),
                Long.toString(edge.successorPhaseId()))).toList());
    }

    /** 路线修订中的前驱与后继标识。 */
    public record Edge(String predecessor, String successor) {
    }
}
