package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 记录作息例外某个编辑版本开始适用的时刻。
 *
 * @author silas
 * @since 2026-11-21
 */
@Getter
@Setter
@NoArgsConstructor
public class ScheduleExceptionRevision {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long scheduleExceptionId;
    private Long exceptionVersion;
    private Long effectiveAt;
    private Boolean deleted;
}
