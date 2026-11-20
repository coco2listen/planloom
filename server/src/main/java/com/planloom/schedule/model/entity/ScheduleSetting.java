package com.planloom.schedule.model.entity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ScheduleSetting {
    private Long id;
    private Integer focusMinutes;
    private Integer restMinutes;
    private Boolean researchAdviceEnabled;
    private Long version;
    private Long updatedAt;
}
