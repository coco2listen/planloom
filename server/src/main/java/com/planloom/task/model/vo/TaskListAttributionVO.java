package com.planloom.task.model.vo;

import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;

public record TaskListAttributionVO(
    PreviewRefVO goal, @JsonInclude(ALWAYS) PreviewRefVO phase) {

}
