package com.planloom.repetition.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO.ReviewPassCarrierDTO;
import com.planloom.repetition.model.vo.ReviewPassDateVO;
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

    /**
     * 按有效实际时段或载体业务日期试算复习完成日。
     *
     * @param sequenceId 序列标识
     * @param round 复习轮次
     * @param stopRunningSegmentId 提交时将结束的载体计时标识
     * @param request 关联本轮的载体
     * @return 试算的完成业务日期
     * @throws com.planloom.common.exception.BusinessException 承载记录无效
     */
    public ReviewPassDateVO previewDate(long sequenceId, int round, String stopRunningSegmentId,
        ReviewPassCarrierDTO request);

    /**
     * 撤销可撤销序列的最近一次有效达标，保留原记录。
     *
     * @param sequenceId 序列标识
     * @param round 复习轮次
     * @param key 幂等键
     * @param request 序列基准版本
     * @return 撤销后的序列
     * @throws com.planloom.common.exception.BusinessException 达标不存在、轮次受锁或序列已作废
     */
    public ReviewSequenceVO undo(long sequenceId, int round, String key, VersionedActionDTO request);
}
