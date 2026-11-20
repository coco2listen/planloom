package com.planloom.execution.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UnplannedActivity {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String businessDate;
    private String name;
    private Long activityTagId;
    private String note;
    private Long noteVoidedAt;
    private Long voidedAt;
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
