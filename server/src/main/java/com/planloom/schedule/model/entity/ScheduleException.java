package com.planloom.schedule.model.entity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ScheduleException {
    private Long id;
    private String businessDate;
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
