package com.planloom.dayplan.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DayPlan {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String businessDate;
    private Long publishedDraftRevisionId;
    private Integer currentVersionNo;
    @Version
    private Long version;
    private Long publishedAt;
    private Long updatedAt;
}
