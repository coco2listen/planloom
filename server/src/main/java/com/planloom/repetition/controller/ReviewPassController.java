package com.planloom.repetition.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.execution.service.ExecutionService;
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

/**
 * Web 复习达标入口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ReviewPassController {
    private final ReviewPassService passes;
    private final ExecutionService execution;

    /**
     * 从明确关联本轮的记录确认复习达标。
     *
     * @param sequenceId 序列标识
     * @param round 复习轮次
     * @param request 版本及承载记录
     * @return 更新后的复习序列
     * @throws BusinessException 不满足达标约束
     */
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ReviewSequenceVO> confirmReviewPass(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @Valid @RequestBody ConfirmReviewPassDTO request) {

        return Result.success(passes.confirm(sequenceId(sequenceId), round, request));
    }

    /**
     * 读取选择额外复习范围时使用的完成业务日期。
     *
     * @param sequenceId 序列标识
     * @param round 复习轮次
     * @param stopRunningSegmentId 提交时将结束的载体计时标识
     * @param carrier 关联本轮的载体
     * @return 试算的完成业务日期
     * @throws BusinessException 承载记录无效
     */
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/preview")
    public Result<ReviewPassDateVO> previewReviewPassDate(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @RequestParam(required = false) @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId,
        @Valid @RequestBody ReviewPassCarrierDTO carrier) {

        return Result.success(passes.previewDate(sequenceId(sequenceId), round, stopRunningSegmentId, carrier));
    }

    /**
     * 撤销序列中最近一次有效达标并保留历史。
     *
     * @param sequenceId 序列标识
     * @param round 复习轮次
     * @param request 序列基准版本
     * @return 更新后的复习序列
     * @throws BusinessException 当前状态或轮次不允许撤销
     */
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/undo")
    public Result<ReviewSequenceVO> undoReviewPass(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(passes.undo(sequenceId(sequenceId), round, request));
    }

    private static long sequenceId(String input) {
        try {
            return Long.parseLong(input);
        } catch (NumberFormatException error) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "复习序列标识无效");
        }
    }
}
