package com.planloom.goal.model.vo;

import java.util.List;

/**
 * 可能在删除后留存的自由文本。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ResidualNoticeVO(List<ResidualTextMatchVO> matches) {
    /** 仅为预览展示的匹配片段。 */
    public record ResidualTextMatchVO(String entityType, String entityId, String field, String snippet) {
    }
}
