package com.planloom.task.model.vo;

import java.util.List;

public record TaskNotesVO(List<TaskNoteVO> items, int total) {
}
