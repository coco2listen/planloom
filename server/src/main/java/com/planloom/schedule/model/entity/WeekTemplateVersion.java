package com.planloom.schedule.model.entity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class WeekTemplateVersion {
    private Long id;
    private String effectiveFromDate;
    private Long version;
    private Long operationId;
    private Long createdAt;
    private Long updatedAt;
}
