package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record DraftHistoryPageVO(
    @NotNull List<@Valid DraftHistoryVO> items,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor,
    @NotNull @Min(0) Integer total) {
}
