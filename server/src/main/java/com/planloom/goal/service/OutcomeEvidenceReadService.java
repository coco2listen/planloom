package com.planloom.goal.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.GoalMapper.ConditionRow;
import com.planloom.goal.mapper.GoalMapper.EvidenceTaskRow;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.vo.EvidenceSummaryVO;
import com.planloom.task.model.enums.TaskStatus;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 根据当前事实返回成果条件的有效性，供验收与预览复用。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class OutcomeEvidenceReadService {
    private final GoalMapper mapper;

    /** @return 当前里程碑的成果条件及证明核验事实 */
    public List<Check> forMilestones(List<Long> milestoneIds) {
        return checks(mapper.conditions(List.of(), milestoneIds));
    }

    /** @return 按阶段分组的退出条件及证明核验事实 */
    public Map<Long, List<Check>> forPhases(List<Long> phaseIds) {
        return phaseIds.isEmpty() ? Map.of() : checks(mapper.conditions(phaseIds, List.of())).stream()
            .collect(Collectors.groupingBy(item -> item.condition().phaseId()));
    }

    /** @return 撤销任务完成后将失效的当前成果证明 */
    public List<TaskEvidence> supportedByTask(long taskId) {
        return mapper.currentEvidenceForTask(taskId).stream()
            .map(row -> new TaskEvidence(
                GoalChangeSupport.ref(RefTargetType.OUTCOME_CONDITION, row.conditionId(), row.content()),
                row.evidenceId()))
            .toList();
    }

    /** @return 带缺失条件明细的验收错误 */
    public static BusinessException incomplete(List<PreviewRefVO> missing) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.EVIDENCE_INCOMPLETE, "有成果条件缺少有效证明",
            problem -> problem.setMissingConditions(missing));
    }

    /** @return 仅缺少有效证明的条件引用 */
    public static List<PreviewRefVO> missing(List<Check> checks) {
        return checks.stream().filter(item -> !item.valid()).map(Check::ref).toList();
    }

    /** @return 证明覆盖和有效性的计数 */
    public static EvidenceSummaryVO summary(List<Check> checks) {
        return new EvidenceSummaryVO(checks.size(), checks.stream().filter(Check::hasEvidence).count(),
            checks.stream().filter(Check::valid).count());
    }

    /**
     * 里程碑引用按其达成状态判断，任务引用按其当前完成状态判断。
     *
     * @return 供页面和验收使用的条件核验结果
     */
    public static Check check(ConditionRow condition, EvidenceTaskRow task, Milestone referenced) {
        if (condition.referencedMilestoneId() != null) {
            boolean achieved = referenced != null && referenced.status() == Milestone.Status.ACHIEVED;
            return new Check(condition, achieved, achieved);
        }
        boolean present = condition.evidenceId() != null;
        boolean valid =
            present && (condition.taskId() == null || (task != null && task.status() == TaskStatus.COMPLETED));
        return new Check(condition, present, valid);
    }

    private List<Check> checks(List<ConditionRow> conditions) {
        List<Long> taskIds = conditions.stream().map(ConditionRow::taskId).filter(Objects::nonNull).distinct().toList();
        List<Long> milestoneIds = conditions.stream().map(ConditionRow::referencedMilestoneId)
            .filter(Objects::nonNull).distinct().toList();
        Map<Long, EvidenceTaskRow> tasks = taskIds.isEmpty() ? Map.of() : mapper.evidenceTasks(taskIds).stream()
            .collect(Collectors.toMap(EvidenceTaskRow::id, Function.identity()));
        Map<Long, Milestone> milestones = milestoneIds.isEmpty() ? Map.of()
            : mapper.evidenceMilestones(milestoneIds).stream()
                .collect(Collectors.toMap(Milestone::id, Function.identity()));
        return conditions.stream().map(row -> check(row, row.taskId() == null ? null : tasks.get(row.taskId()),
            row.referencedMilestoneId() == null ? null : milestones.get(row.referencedMilestoneId()))).toList();
    }

    /**
     * 已加载条件及其当前有效性。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Check(ConditionRow condition, boolean hasEvidence, boolean valid) {
        /** @return 当前条件的显示引用 */
        public PreviewRefVO ref() {
            return GoalChangeSupport.ref(RefTargetType.OUTCOME_CONDITION, condition.id(), condition.content());
        }

        /** @return 当时用于验收的证明或里程碑引用 */
        public AcceptedEvidence accepted() {
            return new AcceptedEvidence(Long.toString(condition.id()), Objects.toString(condition.evidenceId(), null),
                Objects.toString(condition.referencedMilestoneId(), null));
        }
    }

    /**
     * 预览所列条件与校验依据绑定的当前证明标识。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record TaskEvidence(PreviewRefVO condition, long evidenceId) {
    }

    /**
     * 保留验收当时所引用的持久化对象标识。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record AcceptedEvidence(String conditionId, String evidenceId, String referencedMilestoneId) {
    }
}
