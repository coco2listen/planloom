package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存一套周模板的生效业务日期、编辑版本与关联操作。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class WeekTemplateVersion {
    private Long id;
    private String effectiveFromDate;
    @Version
    private Long version;
    private Long operationId;
    private Long createdAt;
    private Long updatedAt;
}
