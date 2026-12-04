package com.planloom.dayreview.model.vo;

import java.util.List;

/**
 * 匹配业务日期、种类或文本条件的备注。
 *
 * @author silas
 * @since 2026-12-03
 */
public record DayNotesVO(List<DayNoteVO> items, int total) {
}
