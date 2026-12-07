package com.planloom.repetition.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.AppendReviewRoundDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ConfirmReviewPassDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ConfirmReviewPassDTO.ReviewPassCarrierDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.RecordTaskLearningCompletionDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.UpdateReviewIntervalsDTO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.DueReviewRoundListVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.RepetitionSettingsVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewPassDateVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewPlacementVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewPassService;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.repetition.service.ReviewSequenceService;
import com.planloom.repetition.service.ReviewSequenceService.LearningRecord;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.parseId;
import static com.planloom.common.web.RecordIds.recordId;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class RepetitionController {
    private static final String ID_PATTERN = "^[0-9]{1,19}$";

    private final ReviewSequenceService sequences;
    private final ReviewPassService passes;
    private final ReviewRoundQueryService rounds;

    @PatchMapping("/repetition/settings")
    public Result<RepetitionSettingsVO> updateRepetitionSettings(
        @Valid @RequestBody UpdateRepetitionSettingsDTO request) {
        return Result.success(sequences.updateSettings(request));
    }

    @PutMapping("/tasks/{taskId}/learning-completion")
    public ResponseEntity<Result<ReviewSequenceVO>> recordTaskLearningCompletion(
        @PathVariable String taskId, @Valid @RequestBody RecordTaskLearningCompletionDTO input) {
        LearningRecord saved = sequences.recordLearning(recordId(taskId), input);
        return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(Result.success(saved.sequence()));
    }

    @PostMapping("/review-sequences/{sequenceId}/pause")
    public Result<ReviewSequenceVO> pauseReviewSequence(@PathVariable String sequenceId) {
        return Result.success(sequences.pause(sequenceId(sequenceId)));
    }

    @PostMapping("/review-sequences/{sequenceId}/resume")
    public Result<ReviewSequenceVO> resumeReviewSequence(@PathVariable String sequenceId) {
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
    public Result<ReviewSequenceVO> updateReviewSequenceIntervals(@PathVariable String sequenceId,
        @Valid @RequestBody UpdateReviewIntervalsDTO request) {
        return Result.success(sequences.updateIntervals(sequenceId(sequenceId), request));
    }

    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ReviewSequenceVO> confirmReviewPass(
        @PathVariable @Pattern(regexp = ID_PATTERN) String sequenceId,
        @PathVariable @Min(1) int round,
        @Valid @RequestBody ConfirmReviewPassDTO request) {
        return Result.success(passes.confirm(sequenceId(sequenceId), round, request));
    }

    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/preview")
    public Result<ReviewPassDateVO> previewReviewPassDate(
        @PathVariable @Pattern(regexp = ID_PATTERN) String sequenceId,
        @PathVariable @Min(1) int round,
        @RequestParam(required = false) @Pattern(regexp = ID_PATTERN) String stopRunningSegmentId,
        @Valid @RequestBody ReviewPassCarrierDTO carrier) {
        return Result.success(passes.previewDate(sequenceId(sequenceId), round, stopRunningSegmentId, carrier));
    }

    @PostMapping("/review-sequences/{sequenceId}/rounds/{round}/pass/undo")
    public Result<ReviewSequenceVO> undoReviewPass(
        @PathVariable @Pattern(regexp = ID_PATTERN) String sequenceId,
        @PathVariable @Min(1) int round) {
        return Result.success(passes.undo(sequenceId(sequenceId), round));
    }

    @GetMapping("/review-rounds/due")
    public Result<DueReviewRoundListVO> listDueReviewRounds(
        @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return Result.success(rounds.dueRounds(date));
    }

    @GetMapping("/review-sequences/{sequenceId}/rounds/{round}/placement-preview")
    public Result<ReviewPlacementVO> previewReviewRoundPlacement(
        @PathVariable @Pattern(regexp = ID_PATTERN) String sequenceId,
        @PathVariable @Min(1) int round,
        @RequestParam @Min(1) int estimatedRemainingMinutes,
        @RequestParam @Min(0) int availableMinutes) {
        return Result.success(rounds.placement(new ReviewRoundKey(sequenceId(sequenceId), round),
            estimatedRemainingMinutes, availableMinutes));
    }

    private static long sequenceId(String value) {
        return parseId(value, () -> new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED,
            "复习序列标识无效", problem -> problem.setFieldErrors(List.of(new FieldError("sequenceId", "必须是十进制雪花 ID")))));
    }
}
