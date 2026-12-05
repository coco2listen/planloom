package com.planloom.dayplan.model.vo;

import com.planloom.task.model.enums.NotSchedulableReason;

public record NotSchedulableConflictDetailVO(String taskId, NotSchedulableReason reason) {
}
