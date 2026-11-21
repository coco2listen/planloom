package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Phase;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import java.util.List;

/**
 * 原始路线编辑、受影响后继及模拟后的路线。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RouteChangePreviewVO(String previewBasis, List<RouteEditPreviewVO> edits,
    List<SuccessorImpactVO> successorImpacts, List<RoutePhaseVO> resultingRoute, int affectedTaskCount) {
    /**
     * 重大路线变更提议的类型化响应字段块。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ProposalVO(RouteChangePreviewVO routeChange) implements PendingChangePreviewVO {
        @Override
        public String previewBasis() {
            return routeChange.previewBasis();
        }
    }

    /**
     * 路线编辑的类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Kind {
        /** 新增阶段。 */
        ADD_PHASE,
        /** 取消并确认跳过阶段。 */
        CANCEL_PHASE,
        /** 新增阶段先后关系。 */
        ADD_PRECEDENCE,
        /** 移除阶段先后关系。 */
        REMOVE_PRECEDENCE,
        /** 替换阶段退出条件。 */
        REPLACE_PHASE_EXIT_CONDITIONS,
        /** 替换里程碑成果条件。 */
        REPLACE_MILESTONE_CONDITIONS,
        /** 移动里程碑。 */
        MOVE_MILESTONE
    }

    /**
     * 一项编辑中涉及的对象和前后值。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record RouteEditPreviewVO(Kind kind, @JsonSetter(nulls = Nulls.SET) PreviewRefVO phase,
        @JsonSetter(nulls = Nulls.SET) PreviewRefVO milestone, @JsonSetter(nulls = Nulls.SET) PreviewRefVO predecessor,
        @JsonSetter(nulls = Nulls.SET) PreviewRefVO successor, @JsonSetter(nulls = Nulls.SET) String newPhaseName,
        @JsonSetter(nulls = Nulls.SET) PreviewRefVO fromPhase, @JsonSetter(nulls = Nulls.SET) PreviewRefVO toPhase,
        List<ConditionPairVO> conditionsBefore, List<ConditionPairVO> conditionsAfter) {
    }

    /**
     * 条件内容及其可空的引用里程碑。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ConditionPairVO(String content,
        @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) PreviewRefVO referencedMilestone) {
    }

    /**
     * 取消阶段后，直接后继不再等待与仍需等待的阶段。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record SuccessorImpactVO(PreviewRefVO phase, List<PreviewRefVO> unblockedBy,
        List<PreviewRefVO> stillWaitingFor) {
    }

    /**
     * 模拟后路线中的阶段及其直接前驱。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record RoutePhaseVO(PreviewRefVO phase, Phase.Status status, List<PreviewRefVO> predecessors) {
    }
}
