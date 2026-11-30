package com.planloom.task.model.vo;

import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;

/**
 * 任务列表中显示的目标归属路径。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskListAttributionVO(
    PreviewRefVO goal, @JsonInclude(ALWAYS) PreviewRefVO phase, @JsonInclude(ALWAYS) PreviewRefVO milestone) {

}
