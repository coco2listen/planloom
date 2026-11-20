package com.planloom.setup.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class PlanningSpace {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String name;
    private Long setupCompletedAt;
    private Long version;
    private Long createdAt;
    private Long updatedAt;
}
