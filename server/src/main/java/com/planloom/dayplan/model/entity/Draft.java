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
public class Draft {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String businessDate;
    private String status;
    private String rejectedReason;
    private Long resolvedAt;
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
