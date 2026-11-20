package com.planloom.dayplan.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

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
