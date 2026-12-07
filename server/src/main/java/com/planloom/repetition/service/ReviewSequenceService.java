package com.planloom.repetition.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.patch.FieldEdits;
import com.planloom.repetition.mapper.ReviewInvestmentMapper;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.AppendReviewRoundDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.RecordTaskLearningCompletionDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ReviewIntervalDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.UpdateReviewIntervalsDTO;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.RepetitionResponseVO.RepetitionSettingsVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.settings.model.entity.GlobalSetting;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.GlobalSettingService;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(rollbackFor = RuntimeException.class)
public class ReviewSequenceService {
    private static final Pattern TOPIC_EDGE_SPACE = Pattern.compile("(?U)^\\s+|\\s+$");

    private final ReviewSequenceMapper sequences;
    private final ReviewPassMapper passes;
    private final ReviewInvestmentMapper investments;
    private final BusinessDayService days;
    private final Clock clock;
    private final TaskMapper tasks;
    private final GlobalSettingService settings;
    private final IdentifierGenerator ids;

    @Transactional(readOnly = true)
    public List<Integer> currentIntervals() {
        return settings.read().repetitionIntervals();
    }

    public long open(long taskId, LocalDate date, Instant now, List<Integer> intervals) {
        long id = ids.nextId(taskId).longValue();
        sequences.openTaskSequence(id, taskId, date, ReviewSequence.encodeIntervals(intervals), now.toEpochMilli());
        return id;
    }

    @Transactional(readOnly = true)
    public boolean hasWholeLearningCompletion(long taskId) {
        return sequences.exists(Wrappers.<ReviewSequence>query().eq("task_id", taskId).isNull("learning_topic")
            .isNotNull("learning_content"));
    }

    public void voidSequence(long sequenceId, Instant now) {
        sequences.voidTaskSequence(sequenceId, now.toEpochMilli());
    }

    @Transactional(readOnly = true)
    public List<ReviewSequenceVO> sequences(long taskId, LocalDate today, boolean web) {
        List<ReviewSequence> rows = sequences.taskSequences(taskId);
        if (rows.isEmpty()) {
            return List.of();
        }
        Map<Long, List<ReviewPass>> bySequence = passes.sequencePasses(
            rows.stream().map(ReviewSequence::id).toList().toString()).stream()
            .collect(Collectors.groupingBy(ReviewPass::getSequenceId));
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual = investments.investments(
            rows.stream().map(ReviewSequence::id).collect(Collectors.toSet()));
        return rows.stream()
            .map(row -> ReviewSequenceConverter.view(row, today, bySequence.getOrDefault(row.id(), List.of()), web,
                actual))
            .sorted(Comparator.comparing(ReviewSequenceVO::status)).toList();
    }

    public RepetitionSettingsVO updateSettings(UpdateRepetitionSettingsDTO request) {
        GlobalSetting row = settings.read();
        FieldEdits fields = new FieldEdits();
        Integer round1 = fields.submit("round1Days", row.getIntervalDays1(), request.round1Days());
        Integer round2 = fields.submit("round2Days", row.getIntervalDays2(), request.round2Days());
        Integer round3 = fields.submit("round3Days", row.getIntervalDays3(), request.round3Days());
        Integer round4 = fields.submit("round4Days", row.getIntervalDays4(), request.round4Days());
        Integer round5 = fields.submit("round5Days", row.getIntervalDays5(), request.round5Days());
        fields.requireSubmitted();
        if (fields.changed()) {
            settings.updateRepetitionIntervals(List.of(round1, round2, round3, round4, round5));
            row = settings.read();
        }
        return new RepetitionSettingsVO(0L, row.getIntervalDays1(), row.getIntervalDays2(), row.getIntervalDays3(),
            row.getIntervalDays4(), row.getIntervalDays5());
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void preserveDeletedTaskName(long id, String name) {
        sequences.preserveTaskName(id, name);
    }

    public LearningRecord recordLearning(long taskId, RecordTaskLearningCompletionDTO request) {
        Task task = tasks.selectActiveById(taskId);
        if (task == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        String topic = request.topic() == null ? null : TOPIC_EDGE_SPACE.matcher(request.topic()).replaceAll("");
        QueryWrapper<ReviewSequence> scope = Wrappers.<ReviewSequence>query().eq("task_id", taskId);
        if (topic == null) {
            scope.isNull("learning_topic");
        } else {
            scope.eq("learning_topic", topic);
        }
        ReviewSequence existing = sequences.selectOne(scope.ne("status", ReviewSequenceStatus.VOIDED.name())
            .orderByDesc("learning_content IS NOT NULL", "created_at", "id").last("LIMIT 1"));
        List<ReviewPass> facts = existing == null ? List.of() : validPasses(existing.id());
        if (existing != null && request.content().equals(existing.learningContent())
            && request.businessDate().equals(existing.baseBusinessDate())) {
            return new LearningRecord(ReviewSequenceConverter.view(existing, today, facts, true), false);
        }
        if (request.businessDate().isAfter(today) || task.status() == TaskStatus.CANCELLED) {
            throw BusinessException.legacyUnprocessableContent(ProblemCode.FIELD_NOT_APPLICABLE,
                "已取消任务或未来业务日不能记录学习完成");
        }
        if (existing != null && existing.learningContent() != null) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, "该学习范围已有完成记录",
                problem -> problem.setLockedFields(List.of(new FieldError("learningCompletion", "该范围已保留学习史"))));
        }
        if (facts.stream()
            .anyMatch(pass -> pass.effectiveCompletionDate().isBefore(request.businessDate()))) {
            throw BusinessException.legacyUnprocessableContent(ProblemCode.FIELD_NOT_APPLICABLE,
                "学习完成日期晚于已有复习完成日期");
        }
        boolean created = existing == null;
        long id = created ? ids.nextId(taskId).longValue() : existing.id();
        if (created) {
            sequences.insert(new ReviewSequence(id, taskId, null, ReviewSequenceStatus.ACTIVE, request.businessDate(),
                ReviewSequence.encodeIntervals(currentIntervals()), topic, request.content(),
                now.toEpochMilli(), now.toEpochMilli()));
        } else {
            sequences.update(update(id, now).set("base_business_date", request.businessDate().toString())
                .set("learning_content", request.content()));
        }
        return new LearningRecord(ReviewSequenceConverter.view(requireSequence(id), today, facts, true), created);
    }

    public ReviewSequenceVO pause(long id) {
        return transition(id, ReviewSequenceStatus.ACTIVE,
            ReviewSequenceStatus.PAUSED);
    }

    public ReviewSequenceVO resume(long id) {
        return transition(id, ReviewSequenceStatus.PAUSED,
            ReviewSequenceStatus.ACTIVE);
    }

    public ReviewSequenceVO updateIntervals(long id, UpdateReviewIntervalsDTO request) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        ReviewSequence row = requireSequence(id);
        List<Integer> previous = row.intervals();
        validateRoundNumbers(request, previous.size());
        List<ReviewPass> facts = validPasses(id);
        requireEditable(ReviewSequenceConverter.status(row, facts));
        Set<Integer> completed = facts.stream().map(ReviewPass::getRoundNo).collect(Collectors.toSet());
        Set<Integer> submitted = new HashSet<>();
        List<ReviewIntervalDTO> changes = new ArrayList<>();
        for (ReviewIntervalDTO interval : request.intervals()) {
            int round = interval.round();
            if (!submitted.add(round)) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "轮次重复",
                    problem -> problem.setFieldErrors(List.of(new FieldError("intervals", "同一轮只能提交一次"))));
            }
            if (completed.contains(round)) {
                throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, "已达标的复习间隔已锁定",
                    problem -> problem.setLockedFields(List.of(
                        new FieldError(intervalField(round), "该轮已确认达标"))));
            }
            if (!previous.get(round - 1).equals(interval.days())) {
                changes.add(interval);
            }
        }

        if (!changes.isEmpty()) {
            List<Integer> updated = new ArrayList<>(previous);
            for (ReviewIntervalDTO change : changes) {
                int round = change.round();
                updated.set(round - 1, change.days());
            }
            sequences
                .update(update(id, now).set("interval_days", ReviewSequence.encodeIntervals(updated)));
        }
        ReviewSequence saved = changes.isEmpty() ? row : requireSequence(id);
        return ReviewSequenceConverter.view(saved, today, facts, true);
    }

    public ReviewSequenceVO appendRound(long id, AppendReviewRoundDTO request) {
        ReviewSequence row = requireSequence(id);
        if (row.status() == ReviewSequenceStatus.VOIDED || row.status() == ReviewSequenceStatus.ENDED) {
            throw invalidTransition(row.status());
        }
        Instant now = clock.instant();
        List<Integer> intervals = new ArrayList<>(row.intervals());
        intervals.add(request.days());
        sequences.update(update(id, now).set("interval_days", ReviewSequence.encodeIntervals(intervals)));
        return sequenceView(id, days.currentDate(now));
    }

    public ReviewSequenceVO end(long id) {
        ReviewSequence row = requireSequence(id);
        requireEditable(ReviewSequenceConverter.status(row, validPasses(id)));
        Instant now = clock.instant();
        sequences.update(update(id, now).set("status", ReviewSequenceStatus.ENDED.name()));
        return sequenceView(id, days.currentDate(now));
    }

    private static void validateRoundNumbers(UpdateReviewIntervalsDTO request, int lastRound) {
        if (request.intervals().stream().anyMatch(interval -> interval.round() > lastRound)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "复习轮次不存在",
                problem -> problem.setFieldErrors(List.of(new FieldError("intervals", "只能调整序列已有轮次"))));
        }
    }

    private ReviewSequenceVO transition(long id, ReviewSequenceStatus expected, ReviewSequenceStatus target) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        ReviewSequence row = requireSequence(id);
        ReviewSequenceStatus status = ReviewSequenceConverter.status(row, validPasses(id));
        if (status != expected) {
            throw invalidTransition(status);
        }
        sequences.update(update(id, now).set("status", target.name()));
        return sequenceView(id, today);
    }

    private ReviewSequenceVO sequenceView(long id, LocalDate today) {
        return ReviewSequenceConverter.view(requireSequence(id), today, validPasses(id), true);
    }

    private static UpdateWrapper<ReviewSequence> update(long id, Instant now) {
        return Wrappers.<ReviewSequence>update().eq("id", id)
            .set("updated_at", now.toEpochMilli());
    }

    private List<ReviewPass> validPasses(long id) {
        return passes.selectList(Wrappers.<ReviewPass>query().eq("sequence_id", id));
    }

    private ReviewSequence requireSequence(long id) {
        ReviewSequence row = sequences.selectById(id);
        if (row != null) {
            return row;
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "复习序列不存在");
    }

    private static String intervalField(int round) {
        return "round" + round + "Days";
    }

    private static void requireEditable(ReviewSequenceStatus status) {
        if (status != ReviewSequenceStatus.ACTIVE && status != ReviewSequenceStatus.PAUSED) {
            throw invalidTransition(status);
        }
    }

    private static BusinessException invalidTransition(ReviewSequenceStatus current) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, "复习序列当前状态不允许此操作",
            problem -> problem.setCurrentStatus(current.name()));
    }

    public record LearningRecord(ReviewSequenceVO sequence, boolean created) {
    }
}
