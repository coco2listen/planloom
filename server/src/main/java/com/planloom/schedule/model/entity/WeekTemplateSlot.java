package com.planloom.schedule.model.entity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class WeekTemplateSlot {
    private Long id;
    private Long templateVersionId;
    private Integer weekday;
    private String startTime;
    private String endTime;
    private Long activityTagId;
    private String activityName;
    private Boolean fixedOccupied;
}
