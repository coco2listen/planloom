package com.planloom.dayplan.model.entity;

import lombok.Getter;
import lombok.Setter;

/**
 * 记录草稿指定修订中的计划项内容。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
public class DraftRevisionItem {
    private Long draftRevisionId;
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
    private String aiReason;
}
