package com.planloom.execution.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.Version;
import com.planloom.execution.model.enums.ExecutionStatus;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PlanItemExecution {
    @TableId(type = IdType.INPUT)
    private Long planItemId;
    private ExecutionStatus status;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String note;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Long noteVoidedAt;
    @Version
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
