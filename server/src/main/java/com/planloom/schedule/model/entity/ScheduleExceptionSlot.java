package com.planloom.schedule.model.entity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ScheduleExceptionSlot {
    private Long id;
    private Long scheduleExceptionId;
    private String startLocal;
    private String endLocal;
    private Integer startOffsetMinutes;
    private Integer endOffsetMinutes;
    private Long activityTagId;
    private String activityName;
    private Boolean fixedOccupied;
}
