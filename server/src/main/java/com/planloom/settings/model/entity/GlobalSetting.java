package com.planloom.settings.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import java.util.List;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class GlobalSetting {
    public static final long ID = 1L;

    @TableId(type = IdType.INPUT)
    private Long id;
    private Long setupCompletedAt;
    private Integer focusMinutes;
    private Integer restMinutes;
    private Boolean researchAdviceEnabled;
    @TableField("interval_days_1")
    private Integer intervalDays1;
    @TableField("interval_days_2")
    private Integer intervalDays2;
    @TableField("interval_days_3")
    private Integer intervalDays3;
    @TableField("interval_days_4")
    private Integer intervalDays4;
    @TableField("interval_days_5")
    private Integer intervalDays5;
    private Long updatedAt;

    public List<Integer> repetitionIntervals() {
        return List.of(intervalDays1, intervalDays2, intervalDays3, intervalDays4, intervalDays5);
    }
}
