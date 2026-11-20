package com.planloom.settings.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存已固化的业务日期、实际起止时刻、配置及正式计划发布标记。
 *
 * @author silas
 * @since 2026-11-20
 */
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
