package com.planloom.dayplan.service.impl;

import com.planloom.dayplan.mapper.DayPlanMapper;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 从计划项标识和计划版本快照中读取跨模块所需的计划项信息。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class DayPlanItemLookupServiceImpl implements DayPlanItemLookupService {
    private final DayPlanMapper mapper;
    private final PlanItemMapper items;

    @Override
    public boolean exists(long id) {
        return items.selectById(id) != null;
    }

    @Override
    public Map<Long, String> titles(Set<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return mapper.historicalTitles(ids).stream().filter(row -> row.title() != null)
            .collect(Collectors.toMap(DayPlanMapper.ItemTitle::id, DayPlanMapper.ItemTitle::title));
    }

    @Override
    public Optional<CurrentItem> currentItem(long id) {
        return Optional.ofNullable(mapper.currentExecutionItem(id));
    }

    @Override
    public Long historicalTaskId(long id) {
        return mapper.historicalTaskId(id);
    }
}
