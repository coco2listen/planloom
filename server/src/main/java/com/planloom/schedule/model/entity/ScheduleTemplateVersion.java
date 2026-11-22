package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存一套作息模板的生效时刻、星期覆盖和关联操作。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class ScheduleTemplateVersion {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long effectiveAt;
    private Integer weekdayMask;
    private Long operationId;
    private Long savedAt;
    private Boolean superseded;
}
