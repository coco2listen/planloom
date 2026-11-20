package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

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
