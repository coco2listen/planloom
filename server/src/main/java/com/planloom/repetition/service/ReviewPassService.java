package com.planloom.repetition.service;

import com.planloom.repetition.model.dto.ConfirmReviewPassDTO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;

/**
 * 按承载记录维护复习达标事实。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface ReviewPassService {
    /**
     * 确认当前轮次，使用承载记录的业务日期推导下一轮。
     *
     * @param sequenceId 序列标识
     * @param round 复习轮次
     * @param key 幂等键
     * @param request 版本与承载记录
     * @return 本次操作的序列读回
     * @throws com.planloom.common.exception.BusinessException 状态、轮次、承载记录、日期或版本不符合条件
     */
    public ReviewSequenceVO confirm(long sequenceId, int round, String key, ConfirmReviewPassDTO request);
}
