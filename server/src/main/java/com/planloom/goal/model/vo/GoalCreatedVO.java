package com.planloom.goal.model.vo;

import java.util.List;

public record GoalCreatedVO(GoalDetailVO goal, List<IdMappingVO> idMappings) {
}
