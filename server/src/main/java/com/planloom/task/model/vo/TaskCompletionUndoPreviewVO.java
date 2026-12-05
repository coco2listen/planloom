package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record TaskCompletionUndoPreviewVO(
    @JsonInclude(ALWAYS) PreviewRefVO reviewSequenceToVoid, int passedRoundCount,
    List<PreviewRefVO> successorsBecomingUnmet) {
}
