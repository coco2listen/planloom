package com.planloom.dayplan.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.mapper.DayPlanMapper;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.mapper.PlanVersionItemMapper;
import com.planloom.dayplan.mapper.PlanVersionMapper;
import com.planloom.dayplan.model.entity.DayPlan;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.model.entity.PlanVersion;
import com.planloom.dayplan.model.entity.PlanVersionItem;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import java.time.LocalDate;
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
    private final PlanVersionItemMapper rows;
    private final PlanVersionMapper versions;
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
        PlanItem item = items.selectById(id);
        if (item == null) {
            return Optional.empty();
        }
        String businessDate = item.getBusinessDate();
        DayPlan plan = mapper.plan(businessDate);
        if (plan == null) {
            return Optional.empty();
        }
        PlanVersion version = versions.version(plan.getId(), plan.getCurrentVersionNo());
        if (version == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(rows.selectOne(Wrappers.<PlanVersionItem>query()
            .eq("plan_version_id", version.getId())
            .eq("plan_item_id", id)
            .eq("kind", "LIFE")))
            .map(row -> new CurrentItem(id, LocalDate.parse(businessDate), row.getLifeTitle()));
    }
}
