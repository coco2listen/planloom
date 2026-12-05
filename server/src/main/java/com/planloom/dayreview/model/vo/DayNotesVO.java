package com.planloom.dayreview.model.vo;

import java.util.List;

public record DayNotesVO(List<DayNoteVO> items, int total) {
}
