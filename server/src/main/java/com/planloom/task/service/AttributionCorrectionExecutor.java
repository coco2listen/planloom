package com.planloom.task.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.service.PendingChangeExecutor;
import com.planloom.task.mapper.AttributionCorrectionMapper;
import com.planloom.task.mapper.TaskGoalLinkMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.AttributionCorrection;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.model.vo.AttributionCorrectionPreviewVO;
import com.planloom.task.model.vo.AttributionCorrectionPreviewVO.AttributionDeltaVO;
import com.planloom.task.model.vo.AttributionCorrectionPreviewVO.ProposalVO;
import com.planloom.task.model.vo.AttributionCorrectionVO;
import com.planloom.task.model.vo.TaskAttributionCorrectionSegmentsVO;
import com.planloom.task.model.vo.TaskAttributionCorrectionSegmentsVO.SegmentVO;
import com.planloom.task.service.TaskExecutionAttributionService.SegmentAttribution;
import com.planloom.task.service.TaskExecutionAttributionService.SegmentChange;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.function.LongUnaryOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 计算并应用历史归属更正，供 Web 与待确认变更共享。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class AttributionCorrectionExecutor
    implements PendingChangeExecutor<AttributionCorrectionExecutor.Scope, ProposalVO> {
    private final TaskMapper tasks;
    private final TaskGoalLinkMapper links;
    private final GoalAttributionService goals;
    private final AttributionCorrectionMapper corrections;
    private final TaskExecutionAttributionService attribution;
    private final AuditService audit;
    private final IdentifierGenerator ids;

    @Override
    public PendingChangeType type() {
        return PendingChangeType.TASK_ATTRIBUTION_CORRECTION;
    }

    @Override
    public Class<Scope> payloadType() {
        return Scope.class;
    }

    @Override
    public Class<ProposalVO> previewType() {
        return ProposalVO.class;
    }

    @Override
    public Prepared<ProposalVO> prepare(Long targetId, Scope payload, Instant now) {
        return plan(requirePath(targetId), payload, now).proposal(targetId);
    }

    @Override
    public Prepared<ProposalVO> prepareForReview(Long targetId, Scope payload, Instant now, long pendingId,
        ProposalVO original) {
        try {
            return prepare(targetId, payload, now);
        } catch (BusinessException e) {
            if (e.problem().getCode() == ProblemCode.ATTRIBUTION_INVALID) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID,
                    e.getMessage());
            }
            throw e;
        }
    }

    /**
     * @param path 任务到根任务的路径
     * @param scope 更正范围
     * @param now 操作时刻
     * @return 当前影响、任务版本与执行方案
     */
    public Plan plan(List<Task> path, Scope scope, Instant now) {
        validateRange(scope.from(), scope.to());
        Set<Long> scopeGoals = goalIds(scope.fromGoal(), scope.toGoal());
        Map<Long, GoalRow> referenced = goals.references(scopeGoals, Set.of(), Set.of()).goals();
        if (referenced.size() != scopeGoals.size()) {
            throw invalid("原目标或新目标不存在");
        }
        validateDestination(path.getLast().id(), scope);
        Task task = path.getFirst();
        AttributionCorrection candidate = new AttributionCorrection(0L, task.id(), scope.from(), scope.to(),
            scope.fromGoal(), scope.toGoal(), 0L, now.toEpochMilli());
        List<SegmentChange> changes = attribution.preview(candidate);
        SortedMap<String, Long> versions = new TreeMap<>();
        versions.put("TASK:" + task.id(), task.version());
        AttributionCorrectionPreviewVO preview = impact(scope, versions, changes, referenced);
        return new Plan(preview, versions, operation -> {
            long id = ids.nextId(candidate).longValue();
            corrections.insert(new AttributionCorrection(id, task.id(), scope.from(), scope.to(),
                scope.fromGoal(), scope.toGoal(), operation, now.toEpochMilli()));
            attribution.replace(changes);
            return id;
        });
    }

    /**
     * @param taskId 任务标识
     * @param from 首个业务日期
     * @param to 最后一个业务日期
     * @return 同一范围内时段的当前事实及目标引用
     */
    public TaskAttributionCorrectionSegmentsVO current(long taskId, LocalDate from, LocalDate to) {
        validateRange(from, to);
        requirePath(taskId);
        List<SegmentAttribution> rows = attribution.current(taskId, from, to);
        Set<Long> goalIds = rows.stream().flatMap(row -> row.goals().stream()).collect(Collectors.toSet());
        Map<Long, PreviewRefVO> references = goals.previewReferences(goalIds);
        List<SegmentVO> items = rows.stream().map(row -> new SegmentVO(Long.toString(row.id()), row.date(),
            Instant.ofEpochMilli(row.startedAt()), row.endedAt() == null ? null : Instant.ofEpochMilli(row.endedAt()),
            row.voided(), row.goals().stream().map(references::get).toList())).toList();
        return new TaskAttributionCorrectionSegmentsVO(items, items.size());
    }

    private static void validateRange(LocalDate from, LocalDate to) {
        if (to.isBefore(from)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.INVALID_TIME_RANGE,
                "开始日期须早于或等于结束日期");
        }
    }

    /**
     * @param taskId 任务标识
     * @return 任务到根任务的路径
     * @throws BusinessException 任务不存在或已经删除
     */
    public List<Task> requirePath(long taskId) {
        List<Task> path = tasks.ancestors(taskId);
        if (!path.isEmpty()) {
            return path;
        }
        if (tasks.wasDeleted(taskId)) {
            throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "任务已永久删除");
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
    }

    /**
     * @param id 已确认的更正标识
     * @return 当前名称投影的更正结果
     */
    public AttributionCorrectionVO applied(long id) {
        AttributionCorrection row = corrections.selectById(id);
        Map<Long, PreviewRefVO> refs = goals.previewReferences(goalIds(row.fromGoalId(), row.toGoalId()));
        return new AttributionCorrectionVO(Long.toString(row.id()), Long.toString(row.taskId()), row.dateFrom(),
            row.dateTo(), refs.get(row.fromGoalId()), row.toGoalId() == null ? null : refs.get(row.toGoalId()),
            Instant.ofEpochMilli(row.confirmedAt()));
    }

    @Override
    public ProposalVO store(ProposalVO proposal) {
        return project(proposal, ref -> identifier(Long.parseLong(ref.id())));
    }

    @Override
    public List<ProposalVO> displayAll(List<ProposalVO> stored) {
        Set<Long> ids = new HashSet<>();
        stored.forEach(proposal -> project(proposal, ref -> {
            ids.add(Long.valueOf(ref.id()));
            return ref;
        }));
        Map<Long, PreviewRefVO> refs = goals.previewReferences(ids);
        return stored.stream().map(proposal -> project(proposal, ref -> refs.get(Long.valueOf(ref.id())))).toList();
    }

    @Override
    public String invalidReason(ProposalVO original, ProposalVO current) {
        return "范围内的执行时段或任务归属在 AI 提议后有修改，原预览已经过期。需要 AI 重新提议";
    }

    private void validateDestination(long rootId, Scope scope) {
        if (scope.toGoal() == null) {
            return;
        }
        QueryWrapper<TaskGoalLink> current = Wrappers.<TaskGoalLink>query()
            .eq("task_id", rootId).eq("goal_id", scope.toGoal());
        if (scope.fromGoal() == scope.toGoal() || !links.exists(current)) {
            throw invalid("新目标须为任务当前有效归属中与原目标不同的目标");
        }
    }

    private AttributionCorrectionPreviewVO impact(Scope scope, SortedMap<String, Long> versions,
        List<SegmentChange> changes, Map<Long, GoalRow> referenced) {
        Set<LocalDate> days = new HashSet<>();
        Map<Delta, Long> totals = new TreeMap<>();
        int count = 0;
        Long durationMillis = null;
        for (SegmentChange row : changes) {
            if (row.voidedAt() == null) {
                count++;
                days.add(row.date());
                if (row.endedAt() != null) {
                    long duration = row.endedAt() - row.startedAt();
                    durationMillis = (durationMillis == null ? 0 : durationMillis) + duration;
                    countDelta(row, scope, totals, duration);
                }
            }
        }
        Set<Long> otherGoals = new HashSet<>();
        totals.keySet().stream().map(Delta::goalId).filter(id -> !referenced.containsKey(id)).forEach(otherGoals::add);
        Map<Long, GoalRow> other = goals.references(otherGoals, Set.of(), Set.of()).goals();
        Comparator<Delta> byScope = Comparator.comparing(Delta::month).thenComparingInt(delta -> {
            if (delta.goalId() == scope.fromGoal()) {
                return 0;
            }
            return scope.toGoal() != null && delta.goalId() == scope.toGoal() ? 1 : 2;
        });
        List<AttributionDeltaVO> deltas = totals.entrySet().stream()
            .sorted(Map.Entry.comparingByKey(byScope.thenComparing(Comparator.naturalOrder()))).map(entry -> {
                Delta key = entry.getKey();
                GoalRow goal = referenced.getOrDefault(key.goalId(), other.get(key.goalId()));
                return new AttributionDeltaVO(ref(goal), key.month(), entry.getValue() / 1000, key.alreadyCounted());
            }).toList();
        String basis = audit.previewBasis(type().name(), List.of(scope, versions, changes));
        return new AttributionCorrectionPreviewVO(basis, scope.from(), scope.to(),
            ref(referenced.get(scope.fromGoal())), ref(referenced.get(scope.toGoal())), count, days.size(),
            durationMillis == null ? null : durationMillis / 1000, deltas, true, true,
            changes.stream().map(row -> Long.toString(row.id())).toList());
    }

    private static void countDelta(SegmentChange row, Scope scope, Map<Delta, Long> totals, long duration) {
        YearMonth month = YearMonth.from(row.date());
        row.before().stream().filter(goal -> !row.after().contains(goal)).forEach(
            goal -> totals.merge(new Delta(month, goal, false), -duration, Long::sum));
        row.after().stream().filter(goal -> !row.before().contains(goal)).forEach(
            goal -> totals.merge(new Delta(month, goal, false), duration, Long::sum));
        if (scope.toGoal() != null && row.before().contains(scope.toGoal()) && row.after().contains(scope.toGoal())
            && row.before().contains(scope.fromGoal()) && !row.after().contains(scope.fromGoal())) {
            totals.putIfAbsent(new Delta(month, scope.toGoal(), true), 0L);
        }
    }

    private static ProposalVO project(ProposalVO proposal, Function<PreviewRefVO, PreviewRefVO> project) {
        AttributionCorrectionPreviewVO preview = proposal.taskAttributionCorrection();
        return new ProposalVO(new AttributionCorrectionPreviewVO(preview.previewBasis(), preview.dateFrom(),
            preview.dateTo(), project.apply(preview.fromGoal()),
            preview.toGoal() == null ? null : project.apply(preview.toGoal()), preview.segmentCount(),
            preview.dayCount(), preview.totalSeconds(), preview.deltas().stream().map(delta -> new AttributionDeltaVO(
                project.apply(delta.goal()), delta.month(), delta.deltaSeconds(), delta.alreadyCounted())).toList(),
            preview.globalTotalUnchanged(), preview.futureBackfillApplies(), null));
    }

    private static PreviewRefVO ref(GoalRow goal) {
        return goal == null ? null : new PreviewRefVO(RefTargetType.GOAL, Long.toString(goal.id()), goal.name(), false);
    }

    private static PreviewRefVO identifier(long id) {
        return new PreviewRefVO(RefTargetType.GOAL, Long.toString(id), null, false);
    }

    private static Set<Long> goalIds(long from, Long to) {
        Set<Long> ids = new HashSet<>();
        ids.add(from);
        if (to != null) {
            ids.add(to);
        }
        return ids;
    }

    private static BusinessException invalid(String reason) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.ATTRIBUTION_INVALID, reason);
    }

    /**
     * 持久化的业务参数，目标只存标识。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Scope(LocalDate from, LocalDate to, long fromGoal, @JsonSetter(nulls = Nulls.SET) Long toGoal) {
    }

    /**
     * 在持有写事务时应用已重新计算的时段变化。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Plan(AttributionCorrectionPreviewVO preview, SortedMap<String, Long> versions,
        LongUnaryOperator apply) {
        /**
         * @param taskId 提议的主任务标识
         * @return 待确认变更执行入口和原始预览
         */
        public Prepared<ProposalVO> proposal(long taskId) {
            return new Prepared<>(new ProposalVO(preview), versions, null, null, operation -> {
                apply.applyAsLong(operation);
                return taskId;
            });
        }
    }

    private record Delta(YearMonth month, long goalId, boolean alreadyCounted) implements Comparable<Delta> {
        @Override
        public int compareTo(Delta other) {
            int byMonth = month.compareTo(other.month);
            if (byMonth != 0) {
                return byMonth;
            }
            int byGoal = Long.compare(goalId, other.goalId);
            return byGoal == 0 ? Boolean.compare(alreadyCounted, other.alreadyCounted) : byGoal;
        }
    }
}
