package com.planloom.dayplan.service;

import com.planloom.dayplan.mapper.DayPlanMapper;
import com.planloom.dayplan.mapper.PlanItemMapper;
import java.time.LocalDate;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class DayPlanItems {
    private final DayPlanMapper mapper;
    private final PlanItemMapper items;

    public record CurrentItem(long id, LocalDate date, String title) {}

    public boolean exists(long id) {
        return items.selectById(id) != null;
    }

    public Optional<String> title(long id) {
        return Optional.ofNullable(mapper.historicalTitle(id));
    }

    public Optional<CurrentItem> currentItem(long id) {
        return Optional.ofNullable(mapper.currentItem(id))
                .map(item -> new CurrentItem(item.id(), LocalDate.parse(item.businessDate()), item.lifeTitle()));
    }
}
