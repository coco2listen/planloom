package com.planloom.settings.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class BusinessDay {
    @TableId(type = IdType.INPUT)
    private String businessDate;
    private Long startAt;
    private Long endAt;
    private String zoneId;
    private String boundaryTime;
    private Long dayBoundarySettingId;
    private Long publishedAt;
}
