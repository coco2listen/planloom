package com.planloom.settings.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.planloom.settings.model.enums.BusinessDaySettingsOutcome;
import lombok.Getter;
import lombok.Setter;

/**
 * 记录配置修订号及成功保存的原始结果，供版本校验和幂等重放使用。
 *
 * @author silas
 * @since 2026-11-23
 */
@Getter
@Setter
@TableName("day_boundary_write")
public class DayBoundaryWrite {
    @TableId(type = IdType.INPUT)
    private Long operationId;
    private Long revision;
    private BusinessDaySettingsOutcome outcome;
    private String effectiveFromDate;
}
