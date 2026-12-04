package com.planloom.dayreview.controller;

import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.service.DayReviewService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 按业务日期读取执行事实。
 *
 * @author silas
 * @since 2026-11-21
 */
@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class DayReviewController {
    private final DayReviewService reviews;

    /**
     * 读取指定业务日期的复盘聚合。
     *
     * @param date 待查询的业务日期
     * @param request 当前请求，用于识别调用渠道
     * @return 同一读快照中的复盘事实
     */
    @McpTool("get_day_review")
    @Operation(summary = "读取复盘页聚合数据",
        description = "Review aggregate for today or a past business date, read in one read-only transaction with a single \"now\".")
    @GetMapping("/days/{businessDate}/review")
    public Result<DayReviewVO> getDayReview(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        HttpServletRequest request) {

        return Result.success(reviews.review(date, SecurityConfig.isMcp(request)));
    }
}
