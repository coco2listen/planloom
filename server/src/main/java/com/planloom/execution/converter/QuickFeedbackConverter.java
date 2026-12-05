package com.planloom.execution.converter;

import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.model.enums.QuickFeedbackKind;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public final class QuickFeedbackConverter {
    private QuickFeedbackConverter() {}

    public static List<QuickFeedbackVO> fromPlanItem(PlanItem item) {
        return project(Long.toString(item.getId()), null, item.getTimeShort(), item.getTimeLong(),
            item.getReasonableMinutes(), item.getNotNow(), item.getReconsiderDate());
    }

    public static List<QuickFeedbackVO> fromActivity(UnplannedActivity activity) {
        return project(null, Long.toString(activity.getId()), activity.getTimeShort(), activity.getTimeLong(),
            activity.getReasonableMinutes(), activity.getNotNow(), activity.getReconsiderDate());
    }

    private static List<QuickFeedbackVO> project(String planItemId, String activityId, Boolean timeShort,
        Boolean timeLong, Integer minutes, Boolean notNow, LocalDate date) {
        List<QuickFeedbackVO> feedback = new ArrayList<>(2);
        if (Boolean.TRUE.equals(timeShort)) {
            feedback.add(view(QuickFeedbackKind.TIME_SHORT, planItemId, activityId, null, null));
        }
        if (Boolean.TRUE.equals(timeLong)) {
            feedback.add(view(QuickFeedbackKind.TIME_LONG, planItemId, activityId, minutes, null));
        }
        if (Boolean.TRUE.equals(notNow)) {
            feedback.add(view(QuickFeedbackKind.NOT_NOW, planItemId, activityId, null, date));
        }
        return feedback;
    }

    public static QuickFeedbackVO view(QuickFeedbackKind kind, String planItemId, String activityId, Integer minutes,
        LocalDate reconsiderDate) {
        String ownerId = planItemId == null ? activityId : planItemId;
        return new QuickFeedbackVO(kind, planItemId, ownerId + "-" + kind.name(), minutes, reconsiderDate, 0L, false,
            activityId);
    }
}
