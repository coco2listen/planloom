package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.task.model.enums.TaskField;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 确认任务完成前供用户核对的影响。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskCompletionPreviewVO(
    String previewBasis, PreviewRefVO task, @JsonInclude(ALWAYS) String completionCriteria,
    List<PreviewRefVO> incompleteDescendants, List<TaskField> lockedFields,
    LocalDate completionBusinessDate, boolean reviewSequenceWillStart,
    @JsonInclude(ALWAYS) LocalDate firstReviewDueDate) {
}
