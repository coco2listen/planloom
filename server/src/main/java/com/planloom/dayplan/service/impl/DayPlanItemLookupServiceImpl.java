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
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
    public Optional<String> title(long id) {
        return Optional.ofNullable(mapper.historicalTitle(id));
    }

    @Override
    public Optional<CurrentItem> currentItem(long id) {
        PlanItem item = items.selectById(id);
        DayPlan plan = item == null ? null : mapper.plan(item.getBusinessDate());
        if (plan == null) {
            return Optional.empty();
        }
        PlanVersion version = versions.version(plan.getId(), plan.getCurrentVersionNo());
        return Optional.ofNullable(rows.selectOne(Wrappers.<PlanVersionItem>query()
                        .eq("plan_version_id", version.getId())
                        .eq("plan_item_id", id)
                        .eq("kind", "LIFE")))
                .map(row -> new CurrentItem(id, LocalDate.parse(item.getBusinessDate()), row.getLifeTitle()));
    }
}
