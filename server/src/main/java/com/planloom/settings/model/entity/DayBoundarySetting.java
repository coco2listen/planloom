package com.planloom.settings.model.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@TableName("day_boundary_setting")
public class DayBoundarySetting {
    private Long id;
    private String effectiveFromDate;
    private String boundaryTime;
    private String zoneId;
    private Long operationId;
    private Long createdAt;
}
