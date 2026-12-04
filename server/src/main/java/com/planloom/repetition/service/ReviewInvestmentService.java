package com.planloom.repetition.service;

import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 从复习载体与明确确认的覆盖读取各轮实际投入。
 *
 * @author silas
 * @since 2026-12-03
 */
public interface ReviewInvestmentService {
    /**
     * 批量读取所选序列各轮有效且已结束的实际时段。
     *
     * @param sequenceIds 复习序列标识
     * @return 按复习轮次索引的实际投入
     */
    public Map<ReviewRoundKey, List<ReviewInvestmentVO>> investments(Set<Long> sequenceIds);
}
