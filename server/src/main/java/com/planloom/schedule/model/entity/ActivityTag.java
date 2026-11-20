package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 持久化活动标签的类别、展示设置、启停状态与编辑版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class ActivityTag {
    private Long id;
    private String name;
    private String category;
    private String builtinCode;
    private String colorKey;
    private Boolean includeInPlan;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Long disabledAt;
    @Version
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
