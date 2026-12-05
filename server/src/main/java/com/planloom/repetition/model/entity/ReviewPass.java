package com.planloom.repetition.model.entity;

import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ReviewPass {
    private Long id;
    private Long sequenceId;
    private Integer roundNo;
    private Long planItemId;
    private Long unplannedActivityId;
    private String actualCompletionBusinessDate;
    private Long confirmedAt;
    private Long batchId;

    public LocalDate effectiveCompletionDate() {
        return LocalDate.parse(actualCompletionBusinessDate);
    }
}
