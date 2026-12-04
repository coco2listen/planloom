package com.planloom.task.service;

import com.planloom.repetition.model.vo.ReviewSequenceVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 由复习模块提供的任务完成事务参与能力。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskCompletionParticipant {
    /**
     * 读取复习设置中五轮默认间隔，供完成预览使用。
     *
     * @return 新序列按轮次采用的当前默认间隔
     */
    public List<Integer> currentIntervals();

    /**
     * 在调用方写事务内开启复习序列。
     *
     * @param taskId 已确认完成的任务
     * @param operation 任务完成的操作记录
     * @param date 本次完成的业务日期
     * @param now 任务完成时刻
     * @param intervals 本次确认使用的五轮间隔
     * @return 新序列标识
     */
    public long open(long taskId, long operation, LocalDate date, Instant now, List<Integer> intervals);

    /**
     * 判断任务是否已有独立于正式完成操作的整项学习事实。
     *
     * @param taskId 原任务标识
     * @return 已有整项学习事实
     */
    public boolean hasWholeLearningCompletion(long taskId);

    /**
     * 在调用方写事务内作废本次完成所开启的序列。
     *
     * @param sequenceId 待作废序列
     * @param operation 完成撤销的操作记录
     * @param now 撤销时刻
     */
    public void voidSequence(long sequenceId, long operation, Instant now);

    /**
     * 读取任务的复习序列与轮次。
     *
     * @param taskId 任务标识
     * @param today 当前业务日期
     * @param web 是否返回 Web 专属写操作
     * @return 当前序列在前，历史序列按开启时刻倒序
     */
    public List<ReviewSequenceVO> sequences(long taskId, LocalDate today, boolean web);
}
