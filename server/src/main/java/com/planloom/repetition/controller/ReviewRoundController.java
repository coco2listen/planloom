package com.planloom.repetition.controller;

import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.repetition.model.vo.DueReviewRoundListVO;
import com.planloom.repetition.service.ReviewRoundQueryService;
import io.swagger.v3.oas.annotations.Operation;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供复习轮次的只读入口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ReviewRoundController {
    private final ReviewRoundQueryService rounds;

    /**
     * 获取所选业务日期的到期轮次。
     *
     * @param date 业务日期
     * @return 到期轮次及排程条件
     */
    @Operation(summary = "读取到期的复习轮次",
        description = "Current rounds of ACTIVE sequences whose due date is not after date, with review schedulability and reasons (06 Q19).")
    @GetMapping("/review-rounds/due")
    @McpTool("list_due_review_rounds")
    public Result<DueReviewRoundListVO> listDueReviewRounds(
        @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        return Result.success(rounds.dueRounds(date));
    }
}
