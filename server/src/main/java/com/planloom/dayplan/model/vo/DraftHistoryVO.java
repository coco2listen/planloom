package com.planloom.dayplan.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 草稿历史记录和该草稿的各次修订快照。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftHistoryVO(
    @NotNull @Valid DraftRecordVO draft,
    @NotNull List<@Valid DraftRevisionVO> revisions) {
}
