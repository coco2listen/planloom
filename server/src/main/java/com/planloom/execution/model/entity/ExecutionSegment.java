package com.planloom.execution.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.Setter;

/**
 * 记录实际执行的时间范围、归属、版本和作废状态。
 *
 * @author silas
 * @since 2026-11-20
 */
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
    @Version
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
