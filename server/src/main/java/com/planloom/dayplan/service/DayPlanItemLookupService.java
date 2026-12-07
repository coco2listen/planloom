package com.planloom.dayplan.service;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.mapper.PlanItemMapper.PlanStartBounds;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemKind;
import com.planloom.execution.model.enums.ExecutionEnums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus;
import com.planloom.execution.model.enums.ExecutionEnums.QuickFeedbackKind;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewRoundVO.RoundPlanItemVO;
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
public class DayPlanItemLookupService {
    private final PlanItemMapper items;

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void preserveDeletedTaskName(long id, String name) {
        items.preserveTaskName(id, name);
    }

    public boolean exists(long id) {
        return items.selectById(id) != null;
    }

    public Map<Long, String> titles(Set<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return items.titles(ids.toString()).stream()
            .collect(Collectors.toMap(PlanItemMapper.ItemTitle::id, PlanItemMapper.ItemTitle::title));
    }

    public Map<Long, LocalDate> businessDates(Set<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return items.selectList(Wrappers.<PlanItem>query().select("id", "business_date")
            .apply("id IN (SELECT value FROM json_each({0}))", ids.toString())).stream()
            .collect(Collectors.toMap(PlanItem::getId, item -> LocalDate.parse(item.getBusinessDate())));
    }

    public Optional<CurrentItem> currentItem(long id) {
        PlanItem item = items.selectById(id);
        if (item == null || items.publication(item.getBusinessDate()) == null) {
            return Optional.empty();
        }
        return Optional.of(new CurrentItem(id, LocalDate.parse(item.getBusinessDate()), titles(Set.of(id)).get(id),
            item.getKind(), item.getTaskId(), item.getReviewSequenceId(), item.getReviewRound(), item.getEndAt()));
    }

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

    public StartBounds startBounds(LocalDate from) {
        PlanStartBounds bounds = items.futurePlanStartBounds(from.toString());
        return bounds == null ? null
            : new StartBounds(Instant.ofEpochMilli(bounds.earliest()), Instant.ofEpochMilli(bounds.latest()));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void reassignBusinessDates(LocalDate from) {
        items.reassignPlanItems(from.toString());
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public int updateNoteAndDisposition(long id, String note, DispositionKind disposition, LocalDate notBeforeDate,
        Instant now) {
        return items.update(executionUpdate(id, now).set("note", note)
            .set("disposition_kind", disposition).set("not_before_date", notBeforeDate));
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public int clearNote(long id, Instant now) {
        return items.update(executionUpdate(id, now).set("note", null));
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public int updateStatus(long id, ExecutionStatus status, Instant now) {
        return items.update(executionUpdate(id, now).set("status", status));
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public int saveFeedback(long id, QuickFeedbackKind kind, boolean active, Integer reasonableMinutes,
        LocalDate reconsiderDate, Instant now) {
        UpdateWrapper<PlanItem> update = executionUpdate(id, now);
        return items.update(switch (kind) {
            case TIME_SHORT, TIME_LONG -> update
                .set("time_short", active && kind == QuickFeedbackKind.TIME_SHORT)
                .set("time_long", active && kind == QuickFeedbackKind.TIME_LONG)
                .set("reasonable_minutes", reasonableMinutes);
            case NOT_NOW -> update.set("not_now", active).set("reconsider_date", reconsiderDate);
        });
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public boolean claimDeadlineNotice(long id) {
        return items.update(Wrappers.<PlanItem>update().eq("id", id).eq("notice_used", false)
            .set("notice_used", true)) == 1;
    }

    private static UpdateWrapper<PlanItem> executionUpdate(long id, Instant now) {
        return Wrappers.<PlanItem>update().eq("id", id).set("updated_at", now.toEpochMilli());
    }

    public record CurrentItem(long id, LocalDate date, String title, PlanItemKind kind, Long taskId,
        Long reviewSequenceId, Integer reviewRound, long endAt) {
    }

    public record StartBounds(Instant earliest, Instant latest) {
    }
}
