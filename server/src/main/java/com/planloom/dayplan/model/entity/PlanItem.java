package com.planloom.dayplan.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemKind;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanWorkIntent;
import com.planloom.execution.model.enums.ExecutionEnums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus;
import java.time.LocalDate;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class PlanItem {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String businessDate;
    private PlanItemKind kind;
    private Long taskId;
    private String taskName;
    private Long reviewSequenceId;
    private Integer reviewRound;
    private Long activityTagId;
    private Long startAt;
    private Long endAt;
    private String lifeTitle;
    private String aiReason;
    private PlanWorkIntent workIntent;
    private ExecutionStatus status;
    private Integer estimatedProgress;
    private String executionPosition;
    private String issue;
    private String note;
    private DispositionKind dispositionKind;
    private LocalDate notBeforeDate;
    private Boolean timeShort;
    private Boolean timeLong;
    private Integer reasonableMinutes;
    private Boolean notNow;
    private LocalDate reconsiderDate;
    private Boolean noticeUsed;
    private Long createdAt;
    private Long updatedAt;
    @TableField(insertStrategy = FieldStrategy.NEVER, updateStrategy = FieldStrategy.NEVER)
    private boolean timeRangeLocked;
}
