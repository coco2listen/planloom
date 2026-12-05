package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import java.time.LocalDate;
import java.util.List;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record TaskExecutionFactVO(LocalDate businessDate, SegmentOwnerType kind, String id, String title,
    ExecutionStatus executionStatus, Long actualSeconds, List<ExecutionSegmentVO> segments, String executionPosition,
    String issue, String note, boolean noteVoided) {
}
