package com.planloom.dayplan.model.vo;

import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.DiffSource;
import com.planloom.dayplan.model.enums.DraftChangeKind;
import com.planloom.dayplan.model.enums.DraftItemField;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.repetition.model.vo.ReviewRefVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * 草稿中计划项的差异类型、字段变化和来源。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftItemChangeVO(
    @Valid ActivityTagRefVO baselineActivityTag,
    @Valid TimeRange baselineTimeRange,
    @Valid DraftItemField field,
    @NotNull @Valid DraftChangeKind kind,
    @NotNull @Size(min = 1) List<DiffSource> sources,
    @Valid PlanItemKind baselineKind,
    @Valid TaskRefVO baselineTask,
    @Valid ReviewRefVO baselineReview) {
    public DraftItemChangeVO(ActivityTagRefVO baselineActivityTag, TimeRange baselineTimeRange,
        DraftItemField field, DraftChangeKind kind, List<DiffSource> sources) {
        this(baselineActivityTag, baselineTimeRange, field, kind, sources, null, null, null);
    }
}
