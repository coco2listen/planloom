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
public class DraftRevisionItem extends BasePlanItemSnapshot {
    private Long draftRevisionId;
    private String aiReason;
}
