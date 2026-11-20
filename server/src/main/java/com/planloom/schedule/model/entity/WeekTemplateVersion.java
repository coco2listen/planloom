package com.planloom.schedule.model.entity;

import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class WeekTemplateVersion {
    private Long id;
    private String effectiveFromDate;
    @Version
    private Long version;
    private Long operationId;
    private Long createdAt;
    private Long updatedAt;
}
