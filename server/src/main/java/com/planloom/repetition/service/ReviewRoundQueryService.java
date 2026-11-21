package com.planloom.repetition.service;

import com.planloom.repetition.model.vo.DueReviewRoundListVO;
import java.time.LocalDate;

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
}
