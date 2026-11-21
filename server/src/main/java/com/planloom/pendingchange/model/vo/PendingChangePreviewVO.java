package com.planloom.pendingchange.model.vo;

import com.fasterxml.jackson.annotation.JsonIgnore;

/**
 * 各执行器提供一个与变更类型对应的预览字段块。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface PendingChangePreviewVO {
    /**
     * 读取提议时计算的业务依据。
     *
     * @return 规范化的预览依据
     */
    @JsonIgnore
    public String previewBasis();
}
