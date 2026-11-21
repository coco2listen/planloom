package com.planloom.execution.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.Version;
import com.planloom.execution.model.enums.DispositionKind;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

/**
 * 计划项或计划外活动上的处置意愿，普通清除保留历史行。
 *
 * @author silas
 * @since 2026-11-21
 */
@Getter
@Setter
public class Disposition {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Long planItemId;
    private Long unplannedActivityId;
    private LocalDate businessDate;
    private DispositionKind kind;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private LocalDate notBeforeDate;
    private Long clearedAt;
    @Version
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
