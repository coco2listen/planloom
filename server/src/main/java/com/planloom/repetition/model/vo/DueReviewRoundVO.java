package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.task.model.vo.TaskDetailVO.SchedulabilityVO;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 在指定业务日期到期的复习轮次及排程条件。
 *
 * @author silas
 * @since 2026-11-21
 */
public record DueReviewRoundVO(String reviewSequenceId, PreviewRefVO task, int round, LocalDate dueDate,
    @JsonInclude(ALWAYS) Long overdueDays, int intervalDays, SchedulabilityVO reviewSchedulable, String topic,
    @JsonInclude(ALWAYS) String lockedScope, @JsonInclude(ALWAYS) String completionCriteria,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) List<ReviewInvestmentVO> investments) {
}
