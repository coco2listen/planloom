package com.planloom.execution.converter;

import com.planloom.execution.model.entity.QuickFeedback;
import com.planloom.execution.model.vo.QuickFeedbackVO;

/**
 * 将执行记录中的快捷反馈投影到读模型。
 *
 * @author silas
 * @since 2026-11-29
 */
public final class QuickFeedbackConverter {
    private QuickFeedbackConverter() {}

    /**
     * @param record 已持久化的快捷反馈
     * @return 快捷反馈读模型
     */
    public static QuickFeedbackVO toView(QuickFeedback record) {
        return new QuickFeedbackVO(record.getKind(), Long.toString(record.getPlanItemId()),
            Long.toString(record.getId()), record.getReasonableMinutes(), record.getReconsiderDate(),
            record.getVersion(), record.getVoidedAt() != null);
    }
}
