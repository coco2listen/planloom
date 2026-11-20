package com.planloom.settings.model.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存从指定业务日期开始生效的业务时区、日界和操作来源。
 *
 * @author silas
 * @since 2026-11-20
 */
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
