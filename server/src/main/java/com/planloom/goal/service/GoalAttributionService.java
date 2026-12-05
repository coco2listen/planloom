package com.planloom.goal.service;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.entity.Phase;
import java.util.Map;
import java.util.Set;

public interface GoalAttributionService {
    public References references(Set<Long> goals, Set<Long> phases);

    public Map<Long, PreviewRefVO> previewReferences(Set<Long> ids);

    record References(Map<Long, GoalRow> goals, Map<Long, PhaseRow> phases) {
    }

    record GoalRow(long id, String name, Status status, Long archivedAt) {
    }

    record PhaseRow(long id, long goalId, String name, Phase.Status status) {
    }
}
