package com.planloom.repetition.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO.ReviewPassCarrierDTO;
import com.planloom.repetition.model.vo.ReviewPassDateVO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewPassService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ReviewPassController {
    private final ReviewPassService passes;

    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ReviewSequenceVO> confirmReviewPass(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @Valid @RequestBody ConfirmReviewPassDTO request) {

        return Result.success(passes.confirm(sequenceId(sequenceId), round, request));
    }

    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/preview")
    public Result<ReviewPassDateVO> previewReviewPassDate(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @RequestParam(required = false) @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId,
        @Valid @RequestBody ReviewPassCarrierDTO carrier) {

        return Result.success(passes.previewDate(sequenceId(sequenceId), round, stopRunningSegmentId, carrier));
    }

    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/undo")
    public Result<ReviewSequenceVO> undoReviewPass(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round) {

        return Result.success(passes.undo(sequenceId(sequenceId), round));
    }

    private static long sequenceId(String input) {
        try {
            return Long.parseLong(input);
        } catch (NumberFormatException error) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "复习序列标识无效");
        }
    }
}
