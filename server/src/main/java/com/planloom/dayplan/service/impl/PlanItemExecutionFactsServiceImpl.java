package com.planloom.dayplan.service.impl;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.service.PlanItemExecutionFactsService;
import com.planloom.execution.model.enums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.QuickFeedbackKind;
import java.time.Instant;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
public class PlanItemExecutionFactsServiceImpl implements PlanItemExecutionFactsService {
    private final PlanItemMapper items;

    @Override
    public int updateNoteAndDisposition(long id, String note, DispositionKind disposition, LocalDate notBeforeDate,
        Instant now) {
        return items.update(executionUpdate(id, now).set("note", note)
            .set("disposition_kind", disposition).set("not_before_date", notBeforeDate));
    }

    @Override
    public int clearNote(long id, Instant now) {
        return items.update(executionUpdate(id, now).set("note", null));
    }

    @Override
    public int updateStatus(long id, ExecutionStatus status, Instant now) {
        return items.update(executionUpdate(id, now).set("status", status));
    }

    @Override
    public int saveFeedback(long id, QuickFeedbackKind kind, boolean active, Integer reasonableMinutes,
        LocalDate reconsiderDate, Instant now) {
        UpdateWrapper<PlanItem> update = executionUpdate(id, now);
        return items.update(switch (kind) {
            case TIME_SHORT, TIME_LONG -> update
                .set("time_short", active && kind == QuickFeedbackKind.TIME_SHORT)
                .set("time_long", active && kind == QuickFeedbackKind.TIME_LONG)
                .set("reasonable_minutes", reasonableMinutes);
            case NOT_NOW -> update.set("not_now", active).set("reconsider_date", reconsiderDate);
        });
    }

    @Override
    public boolean claimDeadlineNotice(long id) {
        return items.update(Wrappers.<PlanItem>update().eq("id", id).eq("notice_used", false)
            .set("notice_used", true)) == 1;
    }

    private static UpdateWrapper<PlanItem> executionUpdate(long id, Instant now) {
        return Wrappers.<PlanItem>update().eq("id", id).set("updated_at", now.toEpochMilli());
    }
}
