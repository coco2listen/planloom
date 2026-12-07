package com.planloom.stats.mapper;

import com.planloom.stats.model.enums.StatsEnums.StatsDimension;
import com.planloom.stats.model.enums.StatsEnums.StatsFilterKind;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface StatsMapper {
    record Selection(StatsDimension dimension, StatsFilterKind kind, Long id) {
    }

    record Window(LocalDate from, LocalDate to, Long startAt, Long endAt) {
    }

    record WindowRow(long plannedActualMillis, long unplannedActualMillis, long segmentCount, long recordedDates,
        Long plannedMillis) {
    }

    record BreakdownRow(Long categoryId, long plannedActualMillis, long unplannedActualMillis) {
    }

    record RunningRow(long startedAt, LocalDate businessDate) {
    }

    record CategoryRow(long id, String name, String colorKey) {
    }

    List<WindowRow> aggregate(@Param("windows") List<Window> windows, @Param("selection") Selection selection);

    List<BreakdownRow> breakdown(@Param("from") LocalDate from, @Param("to") LocalDate to,
        @Param("dimension") StatsDimension dimension);

    long confirmedTasks(@Param("from") LocalDate from, @Param("to") LocalDate to,
        @Param("selection") Selection selection);

    RunningRow running(@Param("from") LocalDate from, @Param("to") LocalDate to);

    List<CategoryRow> categories(@Param("ids") Set<Long> ids, @Param("dimension") StatsDimension dimension);
}
