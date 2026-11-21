package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 撤销完成前供用户核对的影响。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskCompletionUndoPreviewVO(
    String previewBasis, @JsonInclude(ALWAYS) PreviewRefVO reviewSequenceToVoid, int passedRoundCount,
    List<PreviewRefVO> successorsBecomingUnmet, List<PreviewRefVO> evidenceBecomingInvalid) {
}
