package com.planloom.repetition.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.execution.model.vo.ExecutionWriteResultVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.ExecutionWriteOperation;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO.ReviewPassCarrierDTO;
import com.planloom.repetition.model.vo.ReviewPassDateVO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewPassService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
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
     * @param key 幂等键
     * @param request 版本及承载记录
     * @return 更新后的复习序列
     * @throws BusinessException 不满足达标或幂等约束
     */
    @Operation(summary = "确认复习达标",
        description = "Web only. Confirms the carrier round and any explicitly selected current due rounds of the same task in one transaction. The completion date is the business date at the end of the final effective actual segment, or the carrier date when no ended segment exists. It cannot precede a covered round’s due date or later recorded investment. Passing the final configured round ends its sequence naturally. A different key on a passed round is 409; the same key replays the original 201. Optional execution status and timer changes apply once to the shared carrier.")
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ReviewSequenceVO> confirmReviewPass(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody ConfirmReviewPassDTO request) {

        return Result.success(passes.confirm(sequenceId(sequenceId), round, key, request));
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
    @Operation(summary = "试算复习完成业务日期",
        description = "Web-only read. Resolves the carrier's completion business date using the end of its latest effective actual segment or its business date when there is no ended segment. If the supplied timer still runs on that carrier, uses the current business date as the prospective end. Does not write facts or confirm eligibility.")
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/preview")
    public Result<ReviewPassDateVO> previewReviewPassDate(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @RequestParam(required = false) @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId,
        @Valid @RequestBody ReviewPassCarrierDTO carrier) {

        return Result.success(passes.previewDate(sequenceId(sequenceId), round, stopRunningSegmentId, carrier));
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
        @PathVariable @Min(1) int round,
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
        description = "Web only. Revokes all passes from the same confirmation when each is the latest valid pass of its sequence. Allowed for ACTIVE, PAUSED and ENDED sequences, refused for VOIDED. Naturally ended sequences become ACTIVE. Keeps pass rows and recomputes due dates in the same transaction.")
    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/undo")
    public Result<ReviewSequenceVO> undoReviewPass(
        @PathVariable @Pattern(regexp = "^[0-9]{1,19}$") String sequenceId,
        @PathVariable @Min(1) int round,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
