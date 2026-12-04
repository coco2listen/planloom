package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存全局专注时长、休息时长和深度研究建议设置。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class ScheduleSetting {
    private Long id;
    private Integer focusMinutes;
    private Integer restMinutes;
    private Boolean requireOnTimeRest;
    private Boolean researchAdviceEnabled;
    @Version
    private Long version;
    private Long updatedAt;
}
