package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ScheduleException {
    private Long id;
    private String businessDate;
    @Version
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
