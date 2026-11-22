package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 标识覆盖指定业务日期整日作息的例外及其编辑版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class ScheduleException {
    private Long id;
    private String businessDate;
    @Version
    private Long version;
    private Long createdAt;
    private Long updatedAt;
    private Boolean deleted;
}
