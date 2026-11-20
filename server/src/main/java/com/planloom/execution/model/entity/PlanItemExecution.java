package com.planloom.execution.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.generated.model.ExecutionStatus;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PlanItemExecution {
    @TableId(type = IdType.INPUT)
    private Long planItemId;
    private ExecutionStatus status;
    private String note;
    private Long noteVoidedAt;
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
