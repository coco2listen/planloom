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

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ReviewRoundController {
    private final ReviewRoundQueryService rounds;

    @GetMapping("/review-rounds/due")
    public Result<DueReviewRoundListVO> listDueReviewRounds(
        @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        return Result.success(rounds.dueRounds(date));
    }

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
