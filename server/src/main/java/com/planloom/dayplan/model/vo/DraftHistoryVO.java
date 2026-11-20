package com.planloom.dayplan.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record DraftHistoryVO(
    @NotNull @Valid DraftRecordVO draft,
    @NotNull List<@Valid DraftRevisionVO> revisions) {
}
