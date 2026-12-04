package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.WriteReceipt;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.dayplan.service.DayPlanItemLookupService.CurrentItem;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.ExecutionWriteOperation;
import com.planloom.execution.service.ExecutionService.ReviewCarrierFacts;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO.ReviewPassCarrierDTO;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO.ReviewCoverageDTO;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.ReviewPassDateVO;
import com.planloom.repetition.model.vo.ReviewRoundStateVO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewInvestmentService;
import com.planloom.repetition.service.ReviewPassService;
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

/**
 * 在同一写事务核对承载记录、记录达标并推进序列。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class ReviewPassServiceImpl implements ReviewPassService {
    /** 达标操作及重放指纹使用的接口名。 */
    private static final String CONFIRM = ExecutionWriteOperation.CONFIRM_REVIEW_PASS.operationId();
    /** 撤销操作及重放指纹使用的接口名。 */
    private static final String UNDO = "undoReviewPass";
    /** 审计中的序列资源类型。 */
    private static final String SEQUENCE = "REVIEW_SEQUENCE";

    private final ReviewSequenceMapper sequences;
    private final ReviewPassMapper passes;
    private final ReviewInvestmentService investments;
    private final DayPlanItemLookupService planItems;
    private final ExecutionService execution;
    private final AuditService audit;
    private final BusinessDayService days;
    private final Clock clock;
    private final IdentifierGenerator identifiers;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ReviewSequenceVO confirm(long sequenceId, int round, String key, ConfirmReviewPassDTO request) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        ReviewRoundKey scope = new ReviewRoundKey(sequenceId, round);
        WriteReceipt receipt = new WriteReceipt(audit, key, CONFIRM, false, request, scope);
        return receipt.write(saved -> sequenceView(saved.resourceId(), today), () -> {
            ReviewSequence sequence = sequence(sequenceId);
            List<Coverage> coverage = new ArrayList<>();
            coverage.add(coverage(sequence, round, request.baseVersion(), today));
            ReviewPass carrier = carrier(sequence, round, request.carrier());
            Set<Long> sequenceIds = new HashSet<>();
            sequenceIds.add(sequenceId);
            if (request.additionalCoverage() != null) {
                for (ReviewCoverageDTO extra : request.additionalCoverage()) {
                    long extraId = id(extra.reviewSequenceId());
                    if (!sequenceIds.add(extraId)) {
                        throw invalidCoverage("同一复习序列只能确认一个当前轮次");
                    }
                    ReviewSequence covered = sequence(extraId);
                    if (covered.taskId() != sequence.taskId()) {
                        throw invalidCoverage("只能同时确认同一原任务的复习范围");
                    }
                    coverage.add(coverage(covered, extra.round(), extra.baseVersion(), today));
                }
            }

            long operation = receipt.operation(now);
            if (request.execution() != null) {
                boolean planned = carrier.getPlanItemId() != null;
                long ownerId = planned ? carrier.getPlanItemId() : carrier.getUnplannedActivityId();
                execution.completeReviewCarrier(planned, ownerId, request.execution().baseVersion(),
                    request.execution().stopRunningSegmentId(), operation, now);
            }
            LocalDate completed = completionDate(carrier, sequenceIds, coverage, today);
            for (Coverage confirmed : coverage) {
                checkDate(completed, today, confirmed.current().dueDate(), confirmed.previousCompletion());
                confirmRange(confirmed, carrier, completed, operation, now);
            }
            return receipt.saveAndRead(HttpStatus.CREATED.value(), SEQUENCE, sequenceId, operation, now,
                () -> sequenceView(sequenceId, today));
        }).body();
    }

    @Override
    @Transactional(readOnly = true)
    public ReviewPassDateVO previewDate(long sequenceId, int round, String stopRunningSegmentId,
        ReviewPassCarrierDTO request) {
        ReviewPass carrier = carrier(sequence(sequenceId), round, request);
        boolean stopsCarrierTimer = stopRunningSegmentId != null && execution.runningTimer()
            .filter(timer -> stopRunningSegmentId.equals(timer.segmentId()) && carrierType(carrier) == timer.ownerType()
                && carrierId(carrier).equals(timer.ownerId()))
            .isPresent();
        if (stopsCarrierTimer) {
            return new ReviewPassDateVO(days.today());
        }
        List<ReviewInvestmentVO> actual = investments.investments(Set.of(sequenceId))
            .getOrDefault(new ReviewRoundKey(sequenceId, round), List.of());
        return new ReviewPassDateVO(carrierCompletionDate(carrier, actual));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ReviewSequenceVO undo(long sequenceId, int round, String key, VersionedActionDTO request) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        ReviewRoundKey scope = new ReviewRoundKey(sequenceId, round);
        WriteReceipt receipt = new WriteReceipt(audit, key, UNDO, false, request, scope);
        return receipt.write(saved -> sequenceView(saved.resourceId(), today), () -> {
            ReviewSequence sequence = sequence(sequenceId);
            checkVersion(sequence, request.baseVersion());
            checkUndoSequence(sequence);
            List<ReviewPass> active = activePasses(sequenceId);
            ReviewPass pass = active.stream().filter(row -> row.getRoundNo() == round).findFirst()
                .orElseThrow(() -> new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_ROUND_NOT_PASSED,
                    "本轮没有可撤销的有效达标"));
            List<ReviewPass> group = passes.selectList(Wrappers.<ReviewPass>query()
                .eq("operation_id", pass.getOperationId()).isNull("revoked_at"));
            for (ReviewPass covered : group) {
                checkUndo(sequence(covered.getReviewSequenceId()), covered.getRoundNo());
            }
            long operation = receipt.operation(now);
            boolean planned = pass.getPlanItemId() != null;
            long ownerId = planned ? pass.getPlanItemId() : pass.getUnplannedActivityId();
            execution.undoReviewCarrierCompletion(planned, ownerId, pass.getOperationId(), operation, now);
            passes.update(Wrappers.<ReviewPass>update().eq("operation_id", pass.getOperationId()).isNull("revoked_at")
                .set("revoked_at", now.toEpochMilli()).set("revoked_operation_id", operation));
            for (ReviewPass covered : group) {
                ReviewSequence coveredSequence = sequence(covered.getReviewSequenceId());
                ReviewSequenceStatus status = coveredSequence.status() == ReviewSequenceStatus.ENDED
                    && !coveredSequence.manuallyEnded() ? ReviewSequenceStatus.ACTIVE : coveredSequence.status();
                updateSequence(coveredSequence, status, operation, now);
            }
            return receipt.saveAndRead(HttpStatus.OK.value(), SEQUENCE, sequenceId, operation, now,
                () -> sequenceView(sequenceId, today));
        }).body();
    }

    private Coverage coverage(ReviewSequence sequence, int round, long baseVersion, LocalDate today) {
        List<ReviewPass> active = activePasses(sequence.id());
        if (active.stream().anyMatch(pass -> pass.getRoundNo() == round)) {
            throw alreadyPassed();
        }
        checkVersion(sequence, baseVersion);
        if (sequence.status() != ReviewSequenceStatus.ACTIVE) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_SEQUENCE_NOT_ACTIVE, "复习序列当前不在进行中",
                problem -> problem.setCurrentStatus(sequence.status().name()));
        }
        List<ReviewRoundStateVO> rounds = ReviewSequenceConverter.rounds(sequence, today, active);
        ReviewRoundStateVO current = rounds.stream().filter(state -> state.passBusinessDate() == null)
            .findFirst().orElseThrow(ReviewPassServiceImpl::alreadyPassed);
        if (round != current.round()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_ROUND_NOT_CURRENT, "请选择当前复习轮次");
        }
        return new Coverage(sequence, current, round == 1 ? null : rounds.get(round - 2).passBusinessDate(),
            rounds.size());
    }

    private LocalDate completionDate(ReviewPass carrier, Set<Long> sequenceIds, List<Coverage> coverage,
        LocalDate today) {
        LocalDate carrierDate = LocalDate.parse(carrier.getCompletionBusinessDate());
        if (carrierDate.isAfter(today)) {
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
        if (!completed.equals(carrierDate)) {
            days.fix(completed);
        }
        return completed;
    }

    private LocalDate carrierCompletionDate(ReviewPass carrier, List<ReviewInvestmentVO> actual) {
        SegmentOwnerType type = carrierType(carrier);
        String id = carrierId(carrier);
        return actual.stream()
            .filter(segment -> segment.ownerType() == type && segment.ownerId().equals(id))
            .map(ReviewInvestmentVO::endedAt).max(Comparator.naturalOrder())
            .map(days::currentDate).orElseGet(() -> LocalDate.parse(carrier.getCompletionBusinessDate()));
    }

    private static SegmentOwnerType carrierType(ReviewPass carrier) {
        return carrier.getPlanItemId() == null ? SegmentOwnerType.UNPLANNED_ACTIVITY : SegmentOwnerType.PLAN_ITEM;
    }

    private static String carrierId(ReviewPass carrier) {
        return Objects
            .toString(carrier.getPlanItemId() == null ? carrier.getUnplannedActivityId() : carrier.getPlanItemId());
    }

    private void confirmRange(Coverage coverage, ReviewPass carrier, LocalDate completed, long operation, Instant now) {
        ReviewPass pass = new ReviewPass();
        pass.setId(identifiers.nextId(pass).longValue());
        pass.setReviewSequenceId(coverage.sequence().id());
        pass.setRoundNo(coverage.current().round());
        pass.setPlanItemId(carrier.getPlanItemId());
        pass.setUnplannedActivityId(carrier.getUnplannedActivityId());
        pass.setCompletionBusinessDate(carrier.getCompletionBusinessDate());
        if (!completed.toString().equals(carrier.getCompletionBusinessDate())) {
            pass.setActualCompletionBusinessDate(completed.toString());
        }
        pass.setConfirmedAt(now.toEpochMilli());
        pass.setOperationId(operation);
        insertPass(pass);
        ReviewSequenceStatus status =
            coverage.current().round() == coverage.roundCount() ? ReviewSequenceStatus.ENDED
                : ReviewSequenceStatus.ACTIVE;
        updateSequence(coverage.sequence(), status, operation, now);
    }

    private void checkUndo(ReviewSequence sequence, int round) {
        checkUndoSequence(sequence);
        if (activePasses(sequence.id()).stream().anyMatch(row -> row.getRoundNo() > round)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.LATER_ROUND_PASSED, "后续复习轮次已达标");
        }
    }

    private static void checkUndoSequence(ReviewSequence sequence) {
        if (sequence.status() == ReviewSequenceStatus.VOIDED) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_SEQUENCE_NOT_ACTIVE, "作废序列不能撤销达标",
                problem -> problem.setCurrentStatus(sequence.status().name()));
        }
    }

    private void updateSequence(ReviewSequence sequence, ReviewSequenceStatus status, long operation, Instant now) {
        long version = sequence.version() + 1;
        sequences.update(Wrappers.<ReviewSequence>update().eq("id", sequence.id()).set("version", version)
            .set("status", status.name()).set("updated_at", now.toEpochMilli()));
        if (status != sequence.status()) {
            audit.revision(operation, SEQUENCE, sequence.id(), version, "status", sequence.status(), status);
        }
    }

    private static BusinessException invalidCoverage(String reason) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, reason);
    }

    private ReviewSequenceVO sequenceView(long id, LocalDate today) {
        return ReviewSequenceConverter.view(sequence(id), today, activePasses(id), true,
            investments.investments(Set.of(id)));
    }

    private static void checkVersion(ReviewSequence sequence, long baseVersion) {
        if (sequence.version() != baseVersion) {
            throw VersionConflict.failure("复习序列已更新，请刷新后重试", sequence.version(),
                VersionConflict.OperationEnum.MODIFY, List.of());
        }
    }

    private ReviewPass carrier(ReviewSequence sequence, int round, ReviewPassCarrierDTO input) {
        if ((input.planItemId() == null) == (input.unplannedActivityId() == null)) {
            throw invalidCarrier();
        }
        ReviewPass pass = new ReviewPass();
        if (input.planItemId() != null) {
            long id = id(input.planItemId());
            CurrentItem plan = planItems.currentItem(id).orElseThrow(() -> planItems.exists(id)
                ? invalidReference() : new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "找不到复习计划项"));
            if (plan.kind() != PlanItemKind.REVIEW) {
                throw invalidReference();
            }
            checkReference(sequence, round, plan.taskId(), plan.reviewSequenceId(), plan.reviewRound());
            pass.setPlanItemId(id);
            pass.setCompletionBusinessDate(plan.date().toString());
        } else {
            long id = id(input.unplannedActivityId());
            ReviewCarrierFacts activity = execution.reviewCarrier(id);
            if (activity.voided()) {
                throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.RECORD_VOIDED, "该计划外活动已作废");
            }
            checkReference(sequence, round, activity.taskId(), activity.sequenceId(), activity.round());
            pass.setUnplannedActivityId(id);
            pass.setCompletionBusinessDate(activity.date().toString());
        }
        return pass;
    }

    private static void checkReference(ReviewSequence sequence, int round, Long taskId, Long sequenceId,
        Integer linkedRound) {
        boolean matchingTask = Objects.equals(sequence.taskId(), taskId);
        boolean matchingRound = Objects.equals(sequence.id(), sequenceId) && Objects.equals(round, linkedRound);
        if (!matchingTask || !matchingRound) {
            throw invalidReference();
        }
    }

    private static void checkDate(LocalDate date, LocalDate today, LocalDate due, LocalDate previousCompletion) {
        if (date.isAfter(today)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID,
                "未来业务日尚不能确认复习达标");
        }
        if (previousCompletion != null && date.isBefore(previousCompletion)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REVIEW_ROUND_ORDER,
                "承载记录的业务日期早于前一轮复习完成日期");
        }
        if (date.isBefore(due)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REVIEW_NOT_DUE,
                "承载记录的业务日期早于本轮复习到期日");
        }
    }

    private ReviewSequence sequence(long id) {
        ReviewSequence sequence = sequences.selectById(id);
        if (sequence != null) {
            return sequence;
        }
        if (audit.deleted(SEQUENCE, id)) {
            throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "复习序列已删除");
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "复习序列不存在");
    }

    private List<ReviewPass> activePasses(long id) {
        return passes.selectList(Wrappers.<ReviewPass>query().eq("review_sequence_id", id).isNull("revoked_at"));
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
            && error.getMessage().contains("review_pass.review_sequence_id, review_pass.round_no");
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

    /**
     * 同一承载记录确认的一个完整复习范围。
     *
     * @author silas
     * @since 2026-12-03
     */
    private record Coverage(ReviewSequence sequence, ReviewRoundStateVO current, LocalDate previousCompletion,
        int roundCount) {
        private ReviewRoundKey key() {
            return new ReviewRoundKey(sequence.id(), current.round());
        }
    }

}
