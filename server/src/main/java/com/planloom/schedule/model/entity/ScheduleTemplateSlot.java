package com.planloom.schedule.model.entity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ScheduleTemplateSlot {
    private Long id;
    private String startTime;
    private String endTime;
    private Long activityTagId;
    private Boolean fixedOccupied;
}
