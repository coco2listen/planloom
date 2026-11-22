package com.planloom.schedule.model.entity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存作息模板中按星期和本地钟面时刻定义的活动时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class ScheduleTemplateSlot {
    private Long id;
    private Long templateVersionId;
    private Integer weekday;
    private String startTime;
    private String endTime;
    private Long activityTagId;
    private String activityName;
    private Boolean fixedOccupied;
}
