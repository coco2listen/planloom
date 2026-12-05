package com.planloom.repetition.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.repetition.model.dto.AppendReviewRoundDTO;
import com.planloom.repetition.model.dto.RecordTaskLearningCompletionDTO;
import com.planloom.repetition.model.dto.UpdateReviewIntervalsDTO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewSequenceService;
import com.planloom.repetition.service.ReviewSequenceService.LearningRecord;
import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.recordId;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ReviewSequenceController {
    private static final Pattern ID = Pattern.compile("[0-9]{1,19}");

    private final ReviewSequenceService sequences;

    @PutMapping("/tasks/{taskId}/learning-completion")
    public ResponseEntity<Result<ReviewSequenceVO>> recordTaskLearningCompletion(
        @PathVariable String taskId, @Valid @RequestBody RecordTaskLearningCompletionDTO input) {

        LearningRecord saved = sequences.recordLearning(recordId(taskId), input);
        return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(Result.success(saved.sequence()));
    }

    @PostMapping("/review-sequences/{sequenceId}/pause")
    public Result<ReviewSequenceVO> pauseReviewSequence(
        @PathVariable String sequenceId) {

        return Result.success(sequences.pause(sequenceId(sequenceId)));
    }

    @PostMapping("/review-sequences/{sequenceId}/resume")
    public Result<ReviewSequenceVO> resumeReviewSequence(
        @PathVariable String sequenceId) {

        return Result.success(sequences.resume(sequenceId(sequenceId)));
    }

    @PostMapping("/review-sequences/{sequenceId}/append-round")
    public Result<ReviewSequenceVO> appendReviewRound(@PathVariable String sequenceId,
        @Valid @RequestBody AppendReviewRoundDTO input) {

        return Result.success(sequences.appendRound(sequenceId(sequenceId), input));
    }

    @PostMapping("/review-sequences/{sequenceId}/end")
    public Result<ReviewSequenceVO> endReviewSequence(@PathVariable String sequenceId) {

        return Result.success(sequences.end(sequenceId(sequenceId)));
    }

    @PatchMapping("/review-sequences/{sequenceId}/intervals")
    public Result<ReviewSequenceVO> updateReviewSequenceIntervals(
        @PathVariable String sequenceId,
        @Valid @RequestBody UpdateReviewIntervalsDTO request) {

        return Result.success(sequences.updateIntervals(sequenceId(sequenceId), request));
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
