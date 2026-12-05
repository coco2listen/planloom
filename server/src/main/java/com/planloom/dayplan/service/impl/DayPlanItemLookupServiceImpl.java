package com.planloom.dayplan.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.repetition.model.vo.ReviewRoundVO.RoundPlanItemVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class DayPlanItemLookupServiceImpl implements DayPlanItemLookupService {
    private final PlanItemMapper items;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void preserveDeletedTaskName(long id, String name) {
        items.preserveTaskName(id, name);
    }

    @Override
    public boolean exists(long id) {
        return items.selectById(id) != null;
    }

    @Override
    public Map<Long, String> titles(Set<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return items.titles(ids.toString()).stream()
            .collect(Collectors.toMap(PlanItemMapper.ItemTitle::id, PlanItemMapper.ItemTitle::title));
    }

    @Override
    public Map<Long, LocalDate> businessDates(Set<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return items.selectList(Wrappers.<PlanItem>query().select("id", "business_date")
            .apply("id IN (SELECT value FROM json_each({0}))", ids.toString())).stream()
            .collect(Collectors.toMap(PlanItem::getId, item -> LocalDate.parse(item.getBusinessDate())));
    }

    @Override
    public Optional<CurrentItem> currentItem(long id) {
        PlanItem item = items.selectById(id);
        if (item == null || items.publication(item.getBusinessDate()) == null) {
            return Optional.empty();
        }
        return Optional.of(new CurrentItem(id, LocalDate.parse(item.getBusinessDate()), titles(Set.of(id)).get(id),
            item.getKind(), item.getTaskId(), item.getReviewSequenceId(), item.getReviewRound(), item.getEndAt()));
    }

    @Override
    public Long historicalTaskId(long id) {
        PlanItem item = items.selectById(id);
        return item == null ? null : item.getTaskId();
    }

    @Override
    public Map<ReviewRoundKey, List<RoundPlanItemVO>> reviewRoundItems(LocalDate date, Set<Long> sequenceIds) {
        if (sequenceIds.isEmpty() || items.publication(date.toString()) == null) {
            return Map.of();
        }
        return items.selectList(Wrappers.<PlanItem>query().eq("business_date", date.toString())
            .apply("review_sequence_id IN (SELECT value FROM json_each({0}))", sequenceIds.toString())
            .orderByAsc("start_at", "id")).stream()
            .collect(Collectors.groupingBy(row -> new ReviewRoundKey(row.getReviewSequenceId(), row.getReviewRound()),
                Collectors.mapping(row -> new RoundPlanItemVO(Long.toString(row.getId()),
                    new TimeRange(Instant.ofEpochMilli(row.getStartAt()).atOffset(ZoneOffset.UTC),
                        Instant.ofEpochMilli(row.getEndAt()).atOffset(ZoneOffset.UTC))),
                    Collectors.toList())));
    }
}
