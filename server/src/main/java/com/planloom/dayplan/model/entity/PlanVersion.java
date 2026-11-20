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
public class PlanVersion {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Long dayPlanId;
    private String businessDate;
    private Integer versionNo;
    private Long operationId;
    private Long createdAt;
}
