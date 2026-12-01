package com.planloom.dayplan.model.entity;

import lombok.Getter;
import lombok.Setter;

/**
 * 草稿修订与正式计划版本都保留的计划项字段。
 *
 * @author silas
 * @since 2026-12-01
 */
@Getter
@Setter
public abstract class BasePlanItemSnapshot {
    private Long planItemId;
    private String businessDate;
    private String kind;
    private Long taskId;
    private Long reviewSequenceId;
    private Integer reviewRound;
    private Long activityTagId;
    private Long startAt;
    private Long endAt;
    private String lifeTitle;
}
