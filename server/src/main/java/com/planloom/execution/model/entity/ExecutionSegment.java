package com.planloom.execution.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ExecutionSegment {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Long planItemId;
    private Long unplannedActivityId;
    private String businessDate;
    private Long startedAt;
    private Long endedAt;
    private Long voidedAt;
    private String voidSource;
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
