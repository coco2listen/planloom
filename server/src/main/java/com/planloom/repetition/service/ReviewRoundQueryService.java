package com.planloom.repetition.service;

import com.planloom.repetition.mapper.ReviewSequenceMapper.ReviewSequenceFacts;
import com.planloom.repetition.model.vo.DueReviewRoundListVO;
import com.planloom.repetition.model.vo.ReviewPlacementVO;
import com.planloom.repetition.model.vo.ReviewRefVO;
import com.planloom.repetition.model.vo.ReviewRoundStateVO;
import com.planloom.repetition.model.vo.ReviewRoundVO;
import com.planloom.task.model.vo.TaskDetailVO.SchedulabilityVO;
import com.planloom.task.service.TaskQueryService.ReviewTaskFacts;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

/**
 * 读取复习轮次及其排程条件。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface ReviewRoundQueryService {
    /**
     * 读取在指定业务日期已到期的进行中序列当前轮次。
     *
     * @param date 用于计算到期日和逾期天数的业务日期
     * @return 到期轮次及每轮可排程状态
     */
    public DueReviewRoundListVO dueRounds(LocalDate date);

    /**
     * 为下一业务日试算指定到期轮次的安排选项。
     *
     * @param key 复习轮次
     * @param estimatedRemainingMinutes 预计剩余分钟
     * @param availableMinutes 现有可排分钟
     * @return 下一业务日的差额和选项
     */
    public ReviewPlacementVO placement(ReviewRoundKey key, int estimatedRemainingMinutes, int availableMinutes);

    /**
     * 批量读取计划引用的复习轮次及其相对于所选日期的可排程状态。
     *
     * @param keys 复习序列与轮次
     * @param date 计划所属业务日期
     * @return 现存复习轮次及其排程事实
     */
    public Map<ReviewRoundKey, PlanningRoundFacts> planningFacts(Set<ReviewRoundKey> keys, LocalDate date);

    /**
     * 按日期批量回读执行载体关联的轮次，包含已暂停及历史序列。
     *
     * @param keys 序列与轮次的键
     * @param date 承载记录所属业务日期
     * @return 按键索引的轮次详情
     */
    public ReviewSequenceFacts reference(long sequenceId);

    public Map<ReviewRoundKey, RoundDetails> rounds(Set<ReviewRoundKey> keys, LocalDate date);

    /**
     * 校验拟关联到计划外活动的轮次。
     *
     * @param taskId 承载活动明确关联的原任务
     * @param key 序列与轮次的键
     * @param date 活动所属业务日期
     * @throws com.planloom.common.exception.BusinessException 引用不存在、不匹配或轮次未确定时
     */
    public void validateActivityRound(long taskId, ReviewRoundKey key, LocalDate date);

    /**
     * 复习轮次的稳定标识。
     *
     * @author silas
     * @since 2026-11-21
     */
    record ReviewRoundKey(long sequenceId, int round) {
    }

    /**
     * 日计划校验及读取需要的轮次事实。
     *
     * @author silas
     * @since 2026-11-21
     */
    record PlanningRoundFacts(ReviewRefVO reference, long taskId, boolean currentAndDue, boolean activeCurrent,
        SchedulabilityVO schedulability, ReviewRoundStateVO state, ReviewTaskFacts task, String topic,
        String scope, String completionCriteria) {
    }

    /**
     * 复习承载记录的轮次视图，以及是否可以进入达标确认。
     *
     * @author silas
     * @since 2026-11-21
     */
    record RoundDetails(ReviewRoundVO view, boolean activeCurrent) {
    }
}
