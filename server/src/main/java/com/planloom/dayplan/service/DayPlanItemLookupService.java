package com.planloom.dayplan.service;

import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.repetition.model.vo.ReviewRoundVO.RoundPlanItemVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

public interface DayPlanItemLookupService {
    public void preserveDeletedTaskName(long id, String name);

    public record CurrentItem(long id, LocalDate date, String title, PlanItemKind kind, Long taskId,
        Long reviewSequenceId, Integer reviewRound, long endAt) {
    }

    public boolean exists(long id);

    public Map<Long, String> titles(Set<Long> ids);

    public Map<Long, LocalDate> businessDates(Set<Long> ids);

    public Optional<CurrentItem> currentItem(long id);

    public Long historicalTaskId(long id);

    public Map<ReviewRoundKey, List<RoundPlanItemVO>> reviewRoundItems(LocalDate date, Set<Long> sequenceIds);
}
