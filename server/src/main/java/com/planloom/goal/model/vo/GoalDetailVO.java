package com.planloom.goal.model.vo;

import java.util.List;

public record GoalDetailVO(GoalHeaderVO goal, List<PhaseVO> phases,
    List<MilestoneVO> milestones, GoalProgressVO progress) {
}
