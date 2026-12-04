package com.planloom.repetition.service.impl;

import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.repetition.mapper.ReviewInvestmentMapper;
import com.planloom.repetition.mapper.ReviewInvestmentMapper.InvestmentRow;
import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.service.ReviewInvestmentService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 汇总正式、计划外和共享覆盖引用，保留时段原有归属与 UTC 时刻。
 *
 * @author silas
 * @since 2026-12-03
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReviewInvestmentServiceImpl implements ReviewInvestmentService {
    private final ReviewInvestmentMapper mapper;

    @Override
    public Map<ReviewRoundKey, List<ReviewInvestmentVO>> investments(Set<Long> sequenceIds) {
        if (sequenceIds.isEmpty()) {
            return Map.of();
        }
        String keys = sequenceIds.toString();
        return Stream.of(mapper.planned(keys), mapper.unplanned(keys), mapper.covered(keys))
            .flatMap(List::stream).distinct()
            .sorted(Comparator.comparingLong(InvestmentRow::startedAt).thenComparingLong(InvestmentRow::id))
            .collect(Collectors.groupingBy(row -> new ReviewRoundKey(row.sequenceId(), row.round()),
                Collectors.mapping(ReviewInvestmentServiceImpl::view, Collectors.toList())));
    }

    private static ReviewInvestmentVO view(InvestmentRow row) {
        boolean planned = row.planItemId() != null;
        return new ReviewInvestmentVO(row.businessDate(), Long.toString(row.id()),
            planned ? SegmentOwnerType.PLAN_ITEM : SegmentOwnerType.UNPLANNED_ACTIVITY,
            Long.toString(planned ? row.planItemId() : row.unplannedActivityId()),
            Instant.ofEpochMilli(row.startedAt()), Instant.ofEpochMilli(row.endedAt()));
    }
}
