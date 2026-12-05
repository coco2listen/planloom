package com.planloom.repetition.service;

import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.util.List;
import java.util.Map;
import java.util.Set;

public interface ReviewInvestmentService {
    public Map<ReviewRoundKey, List<ReviewInvestmentVO>> investments(Set<Long> sequenceIds);
}
