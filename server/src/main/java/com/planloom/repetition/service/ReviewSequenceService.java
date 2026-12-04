package com.planloom.repetition.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.repetition.model.dto.AppendReviewRoundDTO;
import com.planloom.repetition.model.dto.RecordTaskLearningCompletionDTO;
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
     * 在原任务下记录用户提供的实际学习内容，必要时开启复习序列。
     *
     * @param taskId 原任务标识
     * @param request 已学完的范围、内容及实际业务日期
     * @param mcp 是否由经授权的 MCP 渠道提交
     * @return 已保存的序列与是否新建
     * @throws com.planloom.common.exception.BusinessException 任务不存在、无法写入或已有不同的学习事实
     */
    public LearningRecord recordLearning(long taskId, RecordTaskLearningCompletionDTO request, boolean mcp);

    /** 保存的学习事实与是否新建复习序列。 */
    record LearningRecord(ReviewSequenceVO sequence, boolean created) {
    }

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
     * 在同一序列中追加用户决定的一轮，允许自然结束的序列继续。
     *
     * @param id 序列标识
     * @param request 当前序列版本与新一轮间隔
     * @return 追加后的序列
     * @throws com.planloom.common.exception.BusinessException 序列不存在、版本过期或不能追加
     */
    public ReviewSequenceVO appendRound(long id, AppendReviewRoundDTO request);

    /**
     * 按用户选择结束复习并保留已完成轮次。
     *
     * @param id 序列标识
     * @param request 当前序列版本
     * @return 已结束的序列
     * @throws com.planloom.common.exception.BusinessException 序列不存在、版本过期或不能结束
     */
    public ReviewSequenceVO end(long id, VersionedActionDTO request);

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
