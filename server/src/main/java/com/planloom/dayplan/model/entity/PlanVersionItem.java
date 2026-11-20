package com.planloom.dayplan.model.entity;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PlanVersionItem {
    private Long planVersionId;
    private Long planItemId;
    private String businessDate;
    private String kind;
    private Long activityTagId;
    private Long startAt;
    private Long endAt;
    private String lifeTitle;
}
