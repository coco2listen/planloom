package com.planloom.dayplan.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 记录业务日期、版本与审核状态的日计划草稿。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class Draft {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String businessDate;
    private String status;
    private String rejectedReason;
    private Long resolvedAt;
    @Version
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
