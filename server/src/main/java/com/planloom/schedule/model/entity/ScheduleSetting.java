package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.Version;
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
    @Version
    private Long version;
    private Long updatedAt;
}
