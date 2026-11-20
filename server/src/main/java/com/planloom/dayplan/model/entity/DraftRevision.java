package com.planloom.dayplan.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 记录草稿一次修订及当时的容量预算、AI 摘要和操作来源。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DraftRevision {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Long draftId;
    private String businessDate;
    private Integer revisionNo;
    private String aiSummary;
    private String capacityStatus;
    private Integer capacityAllocatableMinutes;
    private Integer capacityScheduledMinutes;
    private Long operationId;
    private Long createdAt;
}
