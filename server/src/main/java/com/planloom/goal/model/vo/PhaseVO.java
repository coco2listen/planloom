package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Phase.Status;
import java.time.LocalDate;
import com.planloom.goal.model.vo.GoalProgressVO.ProgressRatioVO;
import java.util.List;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record PhaseVO(String phaseId, String name, String description, Status status,
    LocalDate expectedDate, int displayOrder, List<String> predecessorPhaseIds,
    List<String> successorPhaseIds, ProgressRatioVO tasks, List<Action> allowedActions,
    List<BlockedActionVO> blockedActions) {
    public enum Action {
        UPDATE_INFO,

        DELETE
    }

    public enum BlockReason {
        GOAL_CANCELLED,

        HAS_TASKS
    }

    public record BlockedActionVO(Action action, BlockReason reason) {
    }
}
