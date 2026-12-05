package com.planloom.dayplan.service.impl;

import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.service.PlanItemDateService;
import java.time.Instant;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class PlanItemDateServiceImpl implements PlanItemDateService {
    private final PlanItemMapper items;

    @Override
    public Instant latestStart(LocalDate from) {
        Long start = items.latestFuturePlanStart(from.toString());
        return start == null ? null : Instant.ofEpochMilli(start);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void reassignBusinessDates(LocalDate from) {
        items.reassignPlanItems(from.toString());
    }
}
