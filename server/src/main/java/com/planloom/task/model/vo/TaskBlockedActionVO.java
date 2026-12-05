package com.planloom.task.model.vo;

import com.planloom.task.model.enums.TaskAction;

public record TaskBlockedActionVO(
    TaskAction action, Reason reason) {

    public enum Reason {
        HAS_SUBTASKS
    }

}
