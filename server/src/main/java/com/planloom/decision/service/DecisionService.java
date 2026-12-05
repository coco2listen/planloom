package com.planloom.decision.service;

import com.planloom.decision.model.dto.CreateDecisionDTO;
import com.planloom.decision.model.dto.UpdateDecisionDTO;
import com.planloom.decision.model.enums.DecisionStatus;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.model.vo.DecisionListVO;
import com.planloom.decision.model.vo.DecisionVO;
import java.util.List;
import java.util.Set;

public interface DecisionService {
    public DecisionListVO list(List<DecisionStatus> statuses, LinkTargetType type, Long id);

    public DecisionVO create(CreateDecisionDTO input);

    public DecisionVO update(long id, UpdateDecisionDTO input);

    public void unlinkDeletedTarget(LinkTargetType type, long id);

    public void unlinkDeletedTargets(Set<DeletedTarget> targets);

    public record DeletedTarget(LinkTargetType type, long id) {
    }
}
