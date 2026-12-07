package com.planloom.execution.model.entity;

import com.planloom.execution.model.enums.ExecutionEnums.ActivityExecutionResult;
import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.execution.model.enums.ExecutionEnums.DispositionKind;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UnplannedActivity {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String businessDate;
    private String name;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private ActivityExecutionResult executionResult;
    private Long activityTagId;
    private Long scheduleStartAt;
    private Long scheduleEndAt;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Long taskId;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Long reviewSequenceId;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Integer reviewRound;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Integer estimatedProgress;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String executionPosition;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String issue;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String note;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Long voidedAt;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private DispositionKind dispositionKind;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private LocalDate notBeforeDate;
    private Boolean timeShort;
    private Boolean timeLong;
    private Integer reasonableMinutes;
    private Boolean notNow;
    private LocalDate reconsiderDate;
    private Boolean noticeUsed;
    private Long createdAt;
    private Long updatedAt;
}
