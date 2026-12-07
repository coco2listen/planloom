package com.planloom.stats.model.dto;

import com.planloom.stats.model.enums.StatsEnums.StatsDimension;
import com.planloom.stats.model.enums.StatsEnums.StatsPeriod;
import java.time.LocalDate;

public record StatsQueryDTO(StatsPeriod period, LocalDate anchor, StatsDimension dimension, String filter) {
}
