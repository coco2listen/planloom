package com.planloom.schedule.model.entity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存作息例外时段的本地起止时刻、可选偏移与活动标签。空本地时刻表示锚定日界。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class ScheduleExceptionSlot {
    private Long id;
    private Long scheduleExceptionId;
    private Long exceptionVersion;
    private String startLocal;
    private String endLocal;
    private Integer startOffsetMinutes;
    private Integer endOffsetMinutes;
    private Long activityTagId;
    private String activityName;
    private Boolean fixedOccupied;
}
