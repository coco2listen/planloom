package com.planloom.execution.converter;

import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.execution.model.entity.QuickFeedback;
import com.planloom.execution.model.enums.QuickFeedbackKind;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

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

    public static List<QuickFeedbackVO> fromPlanItem(PlanItem item) {
        List<QuickFeedbackVO> views = new ArrayList<>(2);
        if (Boolean.TRUE.equals(item.getTimeShort())) {
            views.add(mergedFeedback(item, QuickFeedbackKind.TIME_SHORT, null, null));
        }
        if (Boolean.TRUE.equals(item.getTimeLong())) {
            views.add(mergedFeedback(item, QuickFeedbackKind.TIME_LONG, item.getReasonableMinutes(), null));
        }
        if (Boolean.TRUE.equals(item.getNotNow())) {
            views.add(mergedFeedback(item, QuickFeedbackKind.NOT_NOW, null, item.getReconsiderDate()));
        }
        return views;
    }

    private static QuickFeedbackVO mergedFeedback(PlanItem item, QuickFeedbackKind kind, Integer minutes,
        LocalDate reconsiderDate) {
        String id = Long.toString(item.getId());
        return new QuickFeedbackVO(kind, id, id, minutes, reconsiderDate, 0L, false);
    }
}
