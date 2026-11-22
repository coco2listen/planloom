package com.planloom.setup.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.setup.model.enums.WelcomeStep;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存规划空间的初始配置与首次引导进度。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class PlanningSpace {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Long setupCompletedAt;
    private WelcomeStep welcomeStep;
    private Boolean welcomeAiSkipped;
    private Long welcomeCompletedAt;
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
