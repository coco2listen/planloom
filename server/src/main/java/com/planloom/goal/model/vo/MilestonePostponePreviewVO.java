package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import java.time.LocalDate;

/**
 * 里程碑日期推后或清空时的原始预览。
 *
 * @author silas
 * @since 2026-11-20
 */
public record MilestonePostponePreviewVO(String previewBasis, PreviewRefVO milestone, LocalDate fromDate,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalDate toDate, int linkedTaskCount) {
    /**
     * 里程碑延期提议的类型化响应字段块。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ProposalVO(MilestonePostponePreviewVO milestonePostpone) implements PendingChangePreviewVO {
        @Override
        public String previewBasis() {
            return milestonePostpone.previewBasis();
        }
    }
}
