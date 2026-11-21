package com.planloom.repetition.model.vo;

import java.util.List;

/**
 * 同一业务日期的到期复习轮次。
 *
 * @author silas
 * @since 2026-11-21
 */
public record DueReviewRoundListVO(List<DueReviewRoundVO> items, int total) {
}
