package com.planloom.dayreview.controller;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.dayreview.model.vo.DayReviewConfirmationVO;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.service.DayReviewService;
import com.planloom.snapshot.service.SnapshotRefresh;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 复盘读取与 Web 首次确认入口。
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
    private final SnapshotRefresh snapshots;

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

    /**
     * 确认当前或过去业务日期的复盘。
     *
     * @param date 业务日期
     * @param key 字段校验通过的幂等键
     * @param response 当前响应，用于返回原写入状态
     * @return 不可变的首次确认结果
     */
    @Operation(summary = "确认复盘",
        description = "Records the first confirmation time only; irreversible and never changes execution records. "
            + "A second confirmation with another Idempotency-Key is 409 with the first confirmation time; a replay with the same key returns the original 201.")
    @PostMapping("/days/{businessDate}/review/confirmation")
    public Result<DayReviewConfirmationVO> confirmDayReview(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        HttpServletResponse response) {

        Replay<DayReviewConfirmationVO> confirmation = reviews.confirm(date, key);
        if (confirmation.applied()) {
            snapshots.reviewConfirmed(date, confirmation.body().confirmedAt().toInstant());
        }
        response.setStatus(confirmation.status());
        return Result.success(confirmation.body());
    }
}
