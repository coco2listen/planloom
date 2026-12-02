package com.planloom.repetition.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.execution.model.vo.ExecutionWriteResultVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.ExecutionWriteOperation;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewPassService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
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
     * @param key 幂等键
     * @param request 版本及承载记录
     * @return 更新后的复习序列
     * @throws BusinessException 不满足达标或幂等约束
     */
    @Operation(summary = "确认复习达标",
        description = "Web only; ACTIVE sequences only (ticket 50 Q6). The completion date is the carrier business date; it must not be before the due date nor before the previous round completion date (06 Q28). Round 5 ends the sequence. A different key on a passed round is 409; the same key replays the original 201. When execution is supplied, records this session as completed and stops the bound timer in the same transaction.")
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ReviewSequenceVO> confirmReviewPass(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) @Max(5) int round,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody ConfirmReviewPassDTO request) {

        return Result.success(passes.confirm(sequenceId(sequenceId), round, key, request));
    }

    /**
     * 核实达标确认的原请求。
     *
     * @param sequenceId 原请求的序列标识
     * @param round 原请求的轮次
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实复习达标确认结果",
        description = "Web-only receipt lookup. Send the original key, target and body. Returns whether the exact request committed without applying or retrying it.")
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/result")
    public Result<ExecutionWriteResultVO> readConfirmReviewPassResult(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) @Max(5) int round,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody ConfirmReviewPassDTO request) {

        return Result.success(execution.readWriteResult(ExecutionWriteOperation.CONFIRM_REVIEW_PASS,
            new ReviewRoundKey(sequenceId(sequenceId), round), key, request));
    }

    /**
     * 撤销序列中最近一次有效达标并保留历史。
     *
     * @param sequenceId 序列标识
     * @param round 复习轮次
     * @param key 幂等键
     * @param request 序列基准版本
     * @return 更新后的复习序列
     * @throws BusinessException 当前状态或轮次不允许撤销
     */
    @Operation(summary = "撤销复习达标",
        description = "Web only. Only the latest valid pass; allowed for ACTIVE, PAUSED and ENDED sequences, refused for VOIDED. PAUSED stays PAUSED; ENDED becomes ACTIVE. Keeps the pass row (revoked_at) and recomputes later due dates in the same transaction.")
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/undo")
    public Result<ReviewSequenceVO> undoReviewPass(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) @Max(5) int round,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(passes.undo(sequenceId(sequenceId), round, key, request));
    }

    private static long sequenceId(String input) {
        try {
            return Long.parseLong(input);
        } catch (NumberFormatException error) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "复习序列标识无效");
        }
    }
}
