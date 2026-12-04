package com.planloom.settings.model.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 业务日期设置的单调修订水位。
 *
 * @author silas
 * @since 2026-12-04
 */
@Getter
@Setter
@NoArgsConstructor
@TableName("day_boundary_revision")
public class DayBoundaryRevision {
    private Long id;
    private long revision;
}
