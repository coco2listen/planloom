package com.planloom.goal.model.vo;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import java.util.List;

/**
 * 原始阶段切换预览，包含完整的完成与启动范围。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PhaseSwitchPreviewVO(String previewBasis, List<PhaseSwitchItemVO> complete,
    List<PreviewRefVO> start, boolean goalActive) {
    /**
     * 阶段切换提议的类型化响应字段块。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ProposalVO(PhaseSwitchPreviewVO phaseSwitch) implements PendingChangePreviewVO {
        @Override
        public String previewBasis() {
            return phaseSwitch.previewBasis();
        }
    }

    /**
     * 拟完成阶段的退出条件及其证明情况。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record PhaseSwitchItemVO(PreviewRefVO phase, List<PhaseSwitchConditionVO> exitConditions, int missingCount) {
    }

    /**
     * 单条阶段退出条件的证明状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record PhaseSwitchConditionVO(PreviewRefVO condition, boolean hasEvidence, boolean valid) {
    }
}
