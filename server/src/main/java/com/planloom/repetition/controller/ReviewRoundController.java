package com.planloom.repetition.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.repetition.model.vo.DueReviewRoundListVO;
import com.planloom.repetition.model.vo.ReviewPlacementVO;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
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
    @GetMapping("/review-rounds/due")
    public Result<DueReviewRoundListVO> listDueReviewRounds(
        @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        return Result.success(rounds.dueRounds(date));
    }

    /**
     * 试算下一业务日可安排的复习时长。
     *
     * @param sequenceId 复习序列标识
     * @param round 复习轮次
     * @param estimatedRemainingMinutes 预计剩余分钟
     * @param availableMinutes 次日可用分钟
     * @return 差额和可选安排
     * @throws BusinessException 复习序列标识或轮次不合法
     */
    @GetMapping("/review-sequences/{sequenceId}/rounds/{round}/placement-preview")
    public Result<ReviewPlacementVO> previewReviewRoundPlacement(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @RequestParam @Min(1) int estimatedRemainingMinutes,
        @RequestParam @Min(0) int availableMinutes) {

        try {
            return Result.success(rounds.placement(new ReviewRoundKey(Long.parseLong(sequenceId), round),
                estimatedRemainingMinutes, availableMinutes));
        } catch (NumberFormatException error) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "复习序列标识无效");
        }
    }

}
