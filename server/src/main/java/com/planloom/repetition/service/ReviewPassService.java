package com.planloom.repetition.service;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemKind;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.dayplan.service.DayPlanItemLookupService.CurrentItem;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.ExecutionService.ReviewCarrierFacts;
import com.planloom.repetition.mapper.ReviewInvestmentMapper;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ConfirmReviewPassDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ConfirmReviewPassDTO.ReviewPassCarrierDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ConfirmReviewPassDTO.ReviewCoverageDTO;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewPassDateVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.sqlite.SQLiteErrorCode;
import org.sqlite.SQLiteException;

@Service
@RequiredArgsConstructor
public class ReviewPassService {

    private final ReviewSequenceMapper sequences;
    private final ReviewPassMapper passes;
    private final ReviewInvestmentMapper investments;
    private final DayPlanItemLookupService planItems;
    private final ExecutionService execution;
    private final BusinessDayService days;
    private final Clock clock;
    private final IdentifierGenerator identifiers;

    @Transactional(rollbackFor = RuntimeException.class)
    public ReviewSequenceVO confirm(long sequenceId, int round, ConfirmReviewPassDTO request) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        ReviewSequence sequence = sequence(sequenceId);
        List<Coverage> coverage = new ArrayList<>();
        coverage.add(coverage(sequence, round));
        Carrier carrier = carrier(sequence, round, request.carrier());
        Set<Long> sequenceIds = new HashSet<>();
        sequenceIds.add(sequenceId);
        if (request.additionalCoverage() != null) {
            for (ReviewCoverageDTO extra : request.additionalCoverage()) {
                long extraId = id(extra.reviewSequenceId());
                if (!sequenceIds.add(extraId)) {
                    throw invalidCoverage("同一复习序列只能确认一个当前轮次");
                }
                ReviewSequence covered = sequence(extraId);
                if (sequence.taskId() == null || !Objects.equals(covered.taskId(), sequence.taskId())) {
                    throw invalidCoverage("只能同时确认同一原任务的复习范围");
                }
                coverage.add(coverage(covered, extra.round()));
            }
        }

        long batchId = identifiers.nextId(carrier).longValue();
        if (request.execution() != null) {
            boolean planned = carrier.planItemId() != null;
            long ownerId = planned ? carrier.planItemId() : carrier.unplannedActivityId();
            execution.completeReviewCarrier(planned, ownerId,
                request.execution().stopRunningSegmentId(), now);
        }
        LocalDate completed = completionDate(carrier, sequenceIds, coverage, today);
        for (Coverage confirmed : coverage) {
            checkDate(completed, today, confirmed.earliestCompletion());
            confirmRange(confirmed, carrier, completed, batchId, now);
        }
        return sequenceView(sequenceId, today);
    }

    @Transactional(readOnly = true)
    public ReviewPassDateVO previewDate(long sequenceId, int round, String stopRunningSegmentId,
        ReviewPassCarrierDTO request) {
        Carrier carrier = carrier(sequence(sequenceId), round, request);
        boolean stopsCarrierTimer = stopRunningSegmentId != null && execution.runningTimer()
            .filter(timer -> stopRunningSegmentId.equals(timer.segmentId()) && carrier.type() == timer.ownerType()
                && carrier.id().equals(timer.ownerId()))
            .isPresent();
        if (stopsCarrierTimer) {
            return new ReviewPassDateVO(days.today());
        }
        List<ReviewInvestmentVO> actual = investments.investments(Set.of(sequenceId))
            .getOrDefault(new ReviewRoundKey(sequenceId, round), List.of());
        return new ReviewPassDateVO(carrierCompletionDate(carrier, actual));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ReviewSequenceVO undo(long sequenceId, int round) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        ReviewSequence sequence = sequence(sequenceId);
        checkUndoSequence(sequence);
        ReviewPass pass = passes.activeRound(sequenceId, round);
        if (pass == null) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_ROUND_NOT_PASSED,
                "本轮没有可撤销的有效达标");
        }
        List<ReviewPass> group = passes.selectList(Wrappers.<ReviewPass>query().eq("batch_id", pass.getBatchId()));
        for (ReviewPass covered : group) {
            checkUndoSequence(sequence(covered.getSequenceId()));
            if (passes.exists(Wrappers.<ReviewPass>query().eq("sequence_id", covered.getSequenceId())
                .gt("round_no", covered.getRoundNo()))) {
                throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.LATER_ROUND_PASSED, "后续复习轮次已达标");
            }
        }
        passes.delete(Wrappers.<ReviewPass>query().eq("batch_id", pass.getBatchId()));
        return sequenceView(sequenceId, today);
    }

    private Coverage coverage(ReviewSequence sequence, int round) {
        List<ReviewPass> active = activePasses(sequence.id());
        if (active.stream().anyMatch(pass -> pass.getRoundNo() == round)) {
            throw alreadyPassed();
        }
        ReviewSequenceStatus status = ReviewSequenceConverter.status(sequence, active);
        if (status != ReviewSequenceStatus.ACTIVE) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_SEQUENCE_NOT_ACTIVE, "复习序列当前不在进行中",
                problem -> problem.setCurrentStatus(status.name()));
        }
        int currentRound = 1;
        LocalDate earliest = sequence.baseBusinessDate();
        for (ReviewPass pass : active) {
            if (pass.getRoundNo() != currentRound) {
                break;
            }
            earliest = pass.effectiveCompletionDate();
            currentRound++;
        }
        if (round != currentRound) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_ROUND_NOT_CURRENT, "请选择当前复习轮次");
        }
        return new Coverage(new ReviewRoundKey(sequence.id(), round), earliest);
    }

    private LocalDate completionDate(Carrier carrier, Set<Long> sequenceIds, List<Coverage> coverage,
        LocalDate today) {
        if (carrier.date().isAfter(today)) {
            throw invalidCoverage("未来业务日尚不能确认复习达标");
        }
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual = investments.investments(sequenceIds);
        LocalDate completed = carrierCompletionDate(carrier, actual.getOrDefault(coverage.getFirst().key(), List.of()));
        boolean hasLaterInvestment =
            coverage.stream().flatMap(row -> actual.getOrDefault(row.key(), List.of()).stream())
                .map(ReviewInvestmentVO::endedAt).max(Comparator.naturalOrder()).map(days::currentDate)
                .filter(date -> date.isAfter(completed)).isPresent();
        if (hasLaterInvestment) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REVIEW_ROUND_ORDER,
                "同轮在之后的业务日期仍有实际投入，请从最后一段记录确认");
        }
        if (!completed.equals(carrier.date())) {
            days.fix(completed);
        }
        return completed;
    }

    private LocalDate carrierCompletionDate(Carrier carrier, List<ReviewInvestmentVO> actual) {
        SegmentOwnerType type = carrier.type();
        String id = carrier.id();
        return actual.stream()
            .filter(segment -> segment.ownerType() == type && segment.ownerId().equals(id))
            .map(ReviewInvestmentVO::endedAt).max(Comparator.naturalOrder())
            .map(days::currentDate).orElse(carrier.date());
    }

    private void confirmRange(Coverage coverage, Carrier carrier, LocalDate completed, long batchId, Instant now) {
        ReviewPass pass = new ReviewPass();
        pass.setId(identifiers.nextId(pass).longValue());
        pass.setSequenceId(coverage.key().sequenceId());
        pass.setRoundNo(coverage.key().round());
        pass.setPlanItemId(carrier.planItemId());
        pass.setUnplannedActivityId(carrier.unplannedActivityId());
        pass.setActualCompletionBusinessDate(completed.toString());
        pass.setConfirmedAt(now.toEpochMilli());
        pass.setBatchId(batchId);
        insertPass(pass);
    }

    private static void checkUndoSequence(ReviewSequence sequence) {
        if (sequence.status() == ReviewSequenceStatus.VOIDED) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_SEQUENCE_NOT_ACTIVE, "作废序列不能撤销达标",
                problem -> problem.setCurrentStatus(sequence.status().name()));
        }
    }

    private static BusinessException invalidCoverage(String reason) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, reason);
    }

    private ReviewSequenceVO sequenceView(long id, LocalDate today) {
        return ReviewSequenceConverter.view(sequence(id), today, activePasses(id), true,
            investments.investments(Set.of(id)));
    }

    private Carrier carrier(ReviewSequence sequence, int round, ReviewPassCarrierDTO input) {
        if ((input.planItemId() == null) == (input.unplannedActivityId() == null)) {
            throw invalidCarrier();
        }
        if (input.planItemId() != null) {
            long id = id(input.planItemId());
            CurrentItem plan = planItems.currentItem(id).orElseThrow(() -> planItems.exists(id)
                ? invalidReference() : new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "找不到复习计划项"));
            if (plan.kind() != PlanItemKind.REVIEW) {
                throw invalidReference();
            }
            checkReference(sequence, round, plan.taskId(), plan.reviewSequenceId(), plan.reviewRound());
            return new Carrier(id, null, plan.date());
        }
        long id = id(input.unplannedActivityId());
        ReviewCarrierFacts activity = execution.reviewCarrier(id);
        if (activity.voided()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.RECORD_VOIDED, "该计划外活动已作废");
        }
        checkReference(sequence, round, activity.taskId(), activity.sequenceId(), activity.round());
        return new Carrier(null, id, activity.date());
    }

    private static void checkReference(ReviewSequence sequence, int round, Long taskId, Long sequenceId,
        Integer linkedRound) {
        boolean matchingTask = Objects.equals(sequence.taskId(), taskId);
        boolean matchingRound = Objects.equals(sequence.id(), sequenceId) && Objects.equals(round, linkedRound);
        if (!matchingTask || !matchingRound) {
            throw invalidReference();
        }
    }

    private static void checkDate(LocalDate date, LocalDate today, LocalDate earliestCompletion) {
        if (date.isAfter(today)) {
            throw invalidCoverage("未来业务日尚不能确认复习达标");
        }
        if (date.isBefore(earliestCompletion)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REVIEW_ROUND_ORDER,
                "实际完成业务日期早于学习完成或前一轮复习完成日期");
        }
    }

    private ReviewSequence sequence(long id) {
        ReviewSequence sequence = sequences.selectById(id);
        if (sequence != null) {
            return sequence;
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "复习序列不存在");
    }

    private List<ReviewPass> activePasses(long id) {
        return passes.selectList(Wrappers.<ReviewPass>query().eq("sequence_id", id).orderByAsc("round_no"));
    }

    private void insertPass(ReviewPass pass) {
        try {
            passes.insert(pass);
        } catch (DataAccessException error) {
            Throwable cause = error.getMostSpecificCause();
            if (cause instanceof SQLiteException sqlite && isActivePassConstraint(sqlite)) {
                throw alreadyPassed();
            }
            throw error;
        }
    }

    private static boolean isActivePassConstraint(SQLiteException error) {
        return error.getResultCode() == SQLiteErrorCode.SQLITE_CONSTRAINT_UNIQUE
            && error.getMessage().contains("review_pass.sequence_id, review_pass.round_no");
    }

    private static BusinessException alreadyPassed() {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_ROUND_ALREADY_PASSED, "本轮复习已经确认达标");
    }

    private static BusinessException invalidReference() {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID,
            "承载记录未关联原任务的该复习序列和轮次");
    }

    private static BusinessException invalidCarrier() {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请选择一个复习承载记录",
            problem -> problem.setFieldErrors(List.of(new FieldError("carrier", "只能提交一个计划项或计划外活动"))));
    }

    private static long id(String input) {
        try {
            return Long.parseLong(input);
        } catch (NumberFormatException error) {
            throw invalidCarrier();
        }
    }

    private record Coverage(ReviewRoundKey key, LocalDate earliestCompletion) {
    }

    private record Carrier(Long planItemId, Long unplannedActivityId, LocalDate date) {
        private SegmentOwnerType type() {
            return planItemId == null ? SegmentOwnerType.UNPLANNED_ACTIVITY : SegmentOwnerType.PLAN_ITEM;
        }

        private String id() {
            return Long.toString(planItemId == null ? unplannedActivityId : planItemId);
        }
    }
}
