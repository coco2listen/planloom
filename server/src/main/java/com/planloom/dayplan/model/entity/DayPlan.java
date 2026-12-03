package com.planloom.dayplan.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 记录业务日期、发布依据和当前计划版本的正式日计划。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DayPlan {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String businessDate;
    private Long publishedDraftRevisionId;
    private Integer currentVersionNo;
    @Version
    private Long version;
    private Long publishedAt;
    private Long updatedAt;
    private Boolean draftAiGenerated;
    private Boolean draftWebEditedBeforePublish;
}
