package com.planloom.dayplan.service;

import com.planloom.execution.model.enums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.QuickFeedbackKind;
import java.time.Instant;
import java.time.LocalDate;

public interface PlanItemExecutionFactsService {
    public int updateNoteAndDisposition(long id, String note, DispositionKind disposition, LocalDate notBeforeDate,
        Instant now);

    public int clearNote(long id, Instant now);

    public int updateStatus(long id, ExecutionStatus status, Instant now);

    public int saveFeedback(long id, QuickFeedbackKind kind, boolean active, Integer reasonableMinutes,
        LocalDate reconsiderDate, Instant now);

    public boolean claimDeadlineNotice(long id);
}
