package com.planloom.dayplan.service.impl;

import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.mapper.DayPlanMapper;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.model.entity.DayPlan;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.repetition.model.vo.ReviewRoundVO.RoundPlanItemVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import java.time.Instant;
import java.util.HashMap;
import java.util.Objects;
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
    private final TaskMapper tasks;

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
        List<DayPlanMapper.ItemTitle> snapshots = mapper.historicalTitles(ids);
        List<Long> taskIds = snapshots.stream().map(DayPlanMapper.ItemTitle::taskId)
            .filter(Objects::nonNull).distinct().toList();
        Map<Long, String> taskNames = taskIds.isEmpty() ? Map.of() : tasks.selectByIds(taskIds).stream()
            .collect(Collectors.toMap(Task::id, Task::name));
        Map<Long, String> titles = HashMap.newHashMap(snapshots.size());
        for (DayPlanMapper.ItemTitle row : snapshots) {
            String title =
                row.title() != null ? row.title() : row.taskId() == null ? null : taskNames.get(row.taskId());
            if (title != null) {
                titles.put(row.id(), title);
            }
        }
        return titles;
    }

    @Override
    public Map<Long, LocalDate> businessDates(Set<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return items.selectByIds(ids).stream().collect(
            Collectors.toMap(PlanItem::getId, item -> LocalDate.parse(item.getBusinessDate())));
    }

    @Override
    public Optional<CurrentItem> currentItem(long id) {
        PlanItem item = items.selectById(id);
        DayPlan plan = item == null ? null : mapper.plan(item.getBusinessDate());
        CurrentItem current = plan == null ? null
            : mapper.currentExecutionItem(id, plan.getId(), plan.getCurrentVersionNo());
        if (current == null || current.title() != null || current.taskId() == null) {
            return Optional.ofNullable(current);
        }
        Task task = tasks.selectById(current.taskId());
        return Optional.of(new CurrentItem(current.id(), current.date(), task == null ? null : task.name(),
            current.kind(), current.taskId(), current.reviewSequenceId(), current.reviewRound(), current.endAt()));
    }

    @Override
    public Long historicalTaskId(long id) {
        return mapper.historicalTaskId(id);
    }

    @Override
    public Map<ReviewRoundKey, List<RoundPlanItemVO>> reviewRoundItems(LocalDate date, Set<Long> sequenceIds) {
        if (sequenceIds.isEmpty()) {
            return Map.of();
        }
        DayPlan plan = mapper.plan(date.toString());
        if (plan == null) {
            return Map.of();
        }
        return mapper.reviewRoundItems(plan.getId(), plan.getCurrentVersionNo(), sequenceIds.toString()).stream()
            .collect(Collectors.groupingBy(row -> new ReviewRoundKey(row.sequenceId(), row.round()),
                Collectors.mapping(row -> new RoundPlanItemVO(Long.toString(row.itemId()),
                    new TimeRange(Instant.ofEpochMilli(row.startAt()).atOffset(ZoneOffset.UTC),
                        Instant.ofEpochMilli(row.endAt()).atOffset(ZoneOffset.UTC))),
                    Collectors.toList())));
    }
}
