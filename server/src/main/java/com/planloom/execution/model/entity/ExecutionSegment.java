package com.planloom.execution.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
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
    private Boolean timerPaused;
    private Long timerDeadlineAt;
    private Long timerStoppedAt;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Long voidedAt;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String voidSource;
    private Long createdAt;
    private Long updatedAt;
}
