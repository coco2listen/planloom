package com.planloom.repetition.service;

import com.planloom.repetition.model.vo.DueReviewRoundListVO;
import com.planloom.repetition.model.vo.ReviewRefVO;
import com.planloom.repetition.model.vo.ReviewRoundStateVO;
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
     * 批量读取计划引用的复习轮次及其相对于所选日期的可排程状态。
     *
     * @param keys 复习序列与轮次
     * @param date 计划所属业务日期
     * @return 现存复习轮次及其排程事实
     */
    public Map<ReviewRoundKey, PlanningRoundFacts> planningFacts(Set<ReviewRoundKey> keys, LocalDate date);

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
    record PlanningRoundFacts(ReviewRefVO reference, long taskId, boolean currentAndDue,
        SchedulabilityVO schedulability, ReviewRoundStateVO state, ReviewTaskFacts task) {
    }
}
