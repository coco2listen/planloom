package com.planloom.goal.model.vo;

import java.util.List;

public record GoalListVO(List<GoalListItemVO> items, int total) {
}
