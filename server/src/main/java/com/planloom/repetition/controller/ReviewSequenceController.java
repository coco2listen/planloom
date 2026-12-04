package com.planloom.repetition.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.repetition.model.dto.AppendReviewRoundDTO;
import com.planloom.repetition.model.dto.RecordTaskLearningCompletionDTO;
import com.planloom.repetition.model.dto.UpdateReviewIntervalsDTO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewSequenceService;
import com.planloom.repetition.service.ReviewSequenceService.LearningRecord;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.recordId;

/**
 * 提供 Web 复习序列维护入口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ReviewSequenceController {
    /** URL 中允许的序列标识格式。 */
    private static final Pattern ID = Pattern.compile("[0-9]{1,19}");

    private final ReviewSequenceService sequences;

    /**
     * 保存用户明确提供的实际学习事实。
     *
     * @param taskId 原任务标识
     * @param input 学习内容、实际业务日期及可选主题
     * @param request 当前渠道
     * @return 关联的复习序列
     * @throws BusinessException 任务不存在、任务或日期不允许写入，或已有不同学习事实
     */
    @McpTool("record_task_learning_completion")
    @Operation(summary = "记录学完的内容",
        description = "Save the explicitly authorized content and actual business date for a complete topic or the whole task. An equal fact is returned unchanged, including after cancellation. New facts require an existing, non-cancelled task and a date no later than the current business date. Task completion, execution and review pass are separate operations.")
    @PutMapping("/tasks/{taskId}/learning-completion")
    public ResponseEntity<Result<ReviewSequenceVO>> recordTaskLearningCompletion(
        @PathVariable String taskId, @Valid @RequestBody RecordTaskLearningCompletionDTO input,
        HttpServletRequest request) {

        LearningRecord saved = sequences.recordLearning(recordId(taskId), input, SecurityConfig.isMcp(request));
        return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(Result.success(saved.sequence()));
    }

    /**
     * 暂停进行中的复习序列。
     *
     * @param sequenceId 序列标识
     * @param key 幂等键
     * @param request 编辑基准版本
     * @return 写入后的序列
     * @throws BusinessException 标识、版本或序列状态不符合请求条件
     */
    @Operation(summary = "暂停复习", description = "Web only; from ACTIVE.")
    @PostMapping("/review-sequences/{sequenceId}/pause")
    public Result<ReviewSequenceVO> pauseReviewSequence(
        @PathVariable String sequenceId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(sequences.pause(sequenceId(sequenceId), key, request));
    }

    /**
     * 恢复已暂停的复习序列。
     *
     * @param sequenceId 序列标识
     * @param key 幂等键
     * @param request 编辑基准版本
     * @return 写入后的序列
     * @throws BusinessException 标识、版本或序列状态不符合请求条件
     */
    @Operation(summary = "恢复复习",
        description = "Web only; from PAUSED. Continues the current round without catching up overdue rounds (06 Q25).")
    @PostMapping("/review-sequences/{sequenceId}/resume")
    public Result<ReviewSequenceVO> resumeReviewSequence(
        @PathVariable String sequenceId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(sequences.resume(sequenceId(sequenceId), key, request));
    }

    /**
     * 追加下一轮，保留既有日期与确认。
     *
     * @param sequenceId 序列标识
     * @param input 当前版本和新轮次间隔
     * @return 追加后的序列
     * @throws BusinessException 序列不存在、版本不匹配或状态不允许此操作
     */
    @Operation(summary = "追加复习轮次",
        description = "Web only. Append a round to an active, paused or naturally ended sequence. A naturally ended sequence resumes.")
    @PostMapping("/review-sequences/{sequenceId}/append-round")
    public Result<ReviewSequenceVO> appendReviewRound(@PathVariable String sequenceId,
        @Valid @RequestBody AppendReviewRoundDTO input) {

        return Result.success(sequences.appendRound(sequenceId(sequenceId), input));
    }

    /**
     * 按用户选择结束序列。
     *
     * @param sequenceId 序列标识
     * @param input 当前版本
     * @return 保留历史的已结束序列
     * @throws BusinessException 序列不存在、版本不匹配或状态不允许此操作
     */
    @Operation(summary = "结束复习",
        description = "Web only. End an active or paused sequence and keep its existing rounds and passes.")
    @PostMapping("/review-sequences/{sequenceId}/end")
    public Result<ReviewSequenceVO> endReviewSequence(@PathVariable String sequenceId,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(sequences.end(sequenceId(sequenceId), input));
    }

    /**
     * 调整尚未达标轮次的复习间隔。
     *
     * @param sequenceId 序列标识
     * @param key 幂等键
     * @param request 编辑基准版本和提交的间隔
     * @return 写入后的序列
     * @throws BusinessException 标识、版本、序列状态或提交轮次不符合请求条件
     */
    @Operation(summary = "调整剩余复习间隔",
        description = "Web only; rounds without a valid pass of ACTIVE or PAUSED sequences. Later due dates are recomputed.")
    @PatchMapping("/review-sequences/{sequenceId}/intervals")
    public Result<ReviewSequenceVO> updateReviewSequenceIntervals(
        @PathVariable String sequenceId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateReviewIntervalsDTO request) {

        return Result.success(sequences.updateIntervals(sequenceId(sequenceId), key, request));
    }

    private static long sequenceId(String value) {
        try {
            if (ID.matcher(value).matches()) {
                return Long.parseLong(value);
            }
        } catch (NumberFormatException error) {
            throw invalidSequenceId();
        }
        throw invalidSequenceId();
    }

    private static BusinessException invalidSequenceId() {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "复习序列标识无效",
            problem -> problem.setFieldErrors(List.of(new FieldError("sequenceId", "必须是十进制雪花 ID"))));
    }
}
