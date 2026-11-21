package com.planloom.repetition.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.repetition.model.dto.UpdateReviewIntervalsDTO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;

/**
 * 维护原任务的复习序列。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface ReviewSequenceService {
    /**
     * 暂停进行中的复习序列。
     *
     * @param id 序列标识
     * @param key 幂等键
     * @param request 当前序列版本
     * @return 暂停后的序列与轮次
     * @throws com.planloom.common.exception.BusinessException 序列不存在、版本过期或不能暂停
     */
    public ReviewSequenceVO pause(long id, String key, VersionedActionDTO request);

    /**
     * 恢复已暂停的序列，从当前轮次继续。
     *
     * @param id 序列标识
     * @param key 幂等键
     * @param request 当前序列版本
     * @return 恢复后的序列与轮次
     * @throws com.planloom.common.exception.BusinessException 序列不存在、版本过期或不能恢复
     */
    public ReviewSequenceVO resume(long id, String key, VersionedActionDTO request);

    /**
     * 修改尚未达标的轮次间隔。
     *
     * @param id 序列标识
     * @param key 幂等键
     * @param request 当前序列版本与间隔
     * @return 更新后的序列与轮次
     * @throws com.planloom.common.exception.BusinessException 序列不存在、版本过期、状态无效或轮次已达标
     */
    public ReviewSequenceVO updateIntervals(long id, String key, UpdateReviewIntervalsDTO request);
}
