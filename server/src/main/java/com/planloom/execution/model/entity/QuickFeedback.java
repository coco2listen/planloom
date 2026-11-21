package com.planloom.execution.model.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.Version;
import com.planloom.execution.model.enums.QuickFeedbackKind;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

/**
 * 持久化计划项快捷反馈的独立版本和作废状态。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
public class QuickFeedback {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Long planItemId;
    private QuickFeedbackKind kind;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Integer reasonableMinutes;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private LocalDate reconsiderDate;
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Long voidedAt;
    @Version
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
