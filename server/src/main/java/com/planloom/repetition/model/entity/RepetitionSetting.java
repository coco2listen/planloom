package com.planloom.repetition.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 持久化五轮复习的默认间隔及配置版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class RepetitionSetting {
    @TableId(type = IdType.INPUT)
    private Long id;
    @Version
    private Long version;
    @TableField("interval_days_1")
    private Integer round1Days;
    @TableField("interval_days_2")
    private Integer round2Days;
    @TableField("interval_days_3")
    private Integer round3Days;
    @TableField("interval_days_4")
    private Integer round4Days;
    @TableField("interval_days_5")
    private Integer round5Days;
    private Long updatedAt;
}
