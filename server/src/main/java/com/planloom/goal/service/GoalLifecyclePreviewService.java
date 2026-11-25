package com.planloom.goal.service;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.LifecycleTaskFacts;
import java.util.List;
import java.util.SortedMap;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 目标生命周期预览共用的类型化事实、版本和依据比较。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class GoalLifecyclePreviewService {
    private final GoalMapper mapper;

    private final TaskQueryService tasks;

    private final AuditService audit;

    /**
     * @param goalId 目标标识
     * @return 当前路线与待办任务
     */
    public GoalFacts goalFacts(long goalId) {
        return new GoalFacts(mapper.phases(goalId), mapper.milestones(goalId), tasks.lifecycleFacts(goalId, null));
    }

    /**
     * @param operation 操作标识
     * @param target 写入对象及当前版本
     * @param facts 间接对象与执行所需的相关事实
     * @return 规范化预览依据
     */
    public String basis(String operation, VersionedTarget target, Record facts) {
        return audit.previewBasis(operation, List.of(target, facts));
    }

    /**
     * @param expected 用户确认的预览依据
     * @param actual 当前写事务中的依据
     */
    public static void verify(String expected, String actual) {
        if (!expected.equals(actual)) {
            throw outdated();
        }
    }

    /** @return 直接对象版本或相关事实已改变的业务错误 */
    public static BusinessException outdated() {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.PREVIEW_OUTDATED, "预览已过期，请重新预览");
    }

    /**
     * 状态操作直接绑定的对象版本。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record VersionedTarget(RefTargetType type, long id, long version) {
        /** @return 提议审核使用的版本绑定 */
        public SortedMap<String, Long> boundVersions() {
            SortedMap<String, Long> versions = new TreeMap<>();
            versions.put(type.name() + ":" + id, version);
            return versions;
        }
    }

    /**
     * 目标状态预览及完成预览所需的当前开放范围。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record GoalFacts(List<Phase> phases, List<Milestone> milestones, List<LifecycleTaskFacts> todoTasks) {
        /** @return 当前进行中的阶段 */
        public List<Phase> activePhases() {
            return phases.stream().filter(phase -> phase.status() == Phase.Status.IN_PROGRESS).toList();
        }

        /** @return 仍未达成的里程碑 */
        public List<Milestone> openMilestones() {
            return milestones.stream()
                .filter(
                    item -> item.status() == Milestone.Status.NOT_ACHIEVED || item.status() == Milestone.Status.PAUSED)
                .toList();
        }
    }
}
