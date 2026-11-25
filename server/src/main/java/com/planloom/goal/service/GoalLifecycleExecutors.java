package com.planloom.goal.service;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.vo.GoalStatusImpactVO;
import com.planloom.goal.model.vo.LifecycleProposalVO;
import com.planloom.goal.model.vo.MilestoneStatusImpactVO;
import com.planloom.goal.service.GoalLifecycleCore.Action;
import com.planloom.goal.service.GoalLifecycleCore.Plan;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.service.PendingChangeExecutor;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 按提议类型注册相同的生命周期业务校验和事务写入。
 *
 * @author silas
 * @since 2026-11-20
 */
@Configuration(proxyBeanMethods = false)
@RequiredArgsConstructor
public class GoalLifecycleExecutors {
    private final GoalLifecycleCore core;

    private final GoalChangeSupport support;

    private final GoalLifecycleReferences references;

    @Bean
    PendingChangeExecutor<Payload, LifecycleProposalVO> goalPauseExecutor() {
        return new LifecycleExecutor(Action.PAUSE, true);
    }

    @Bean
    PendingChangeExecutor<Payload, LifecycleProposalVO> goalResumeExecutor() {
        return new LifecycleExecutor(Action.RESUME, true);
    }

    @Bean
    PendingChangeExecutor<Payload, LifecycleProposalVO> goalCancelExecutor() {
        return new LifecycleExecutor(Action.CANCEL, true);
    }

    @Bean
    PendingChangeExecutor<Payload, LifecycleProposalVO> milestonePauseExecutor() {
        return new LifecycleExecutor(Action.PAUSE, false);
    }

    @Bean
    PendingChangeExecutor<Payload, LifecycleProposalVO> milestoneResumeExecutor() {
        return new LifecycleExecutor(Action.RESUME, false);
    }

    @Bean
    PendingChangeExecutor<Payload, LifecycleProposalVO> milestoneCancelExecutor() {
        return new LifecycleExecutor(Action.CANCEL, false);
    }

    /**
     * 显式保存提议的请求参数。冻结契约没有其他生命周期写入参数。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Payload(long baseVersion) {
    }

    /**
     * @param plan 已校验的生命周期计划
     * @param action 生命周期动作
     * @return 可以存储的提议与版本、执行计划
     */
    public static PendingChangeExecutor.Prepared<LifecycleProposalVO> goal(
        Plan<GoalStatusImpactVO> plan,
        Action action) {
        var preview = plan.preview();
        LifecycleProposalVO proposal = switch (action) {
            case PAUSE -> new LifecycleProposalVO(preview, null, null, null, null, null);
            case RESUME -> new LifecycleProposalVO(null, preview, null, null, null, null);
            case CANCEL -> new LifecycleProposalVO(null, null, preview, null, null, null);
        };
        return new PendingChangeExecutor.Prepared<>(proposal.mapRefs(GoalLifecycleExecutors::idOnly),
            plan.target().boundVersions(), null, null,
            plan.execution());
    }

    /**
     * @param plan 已校验的生命周期计划
     * @param action 生命周期动作
     * @return 可以存储的提议与版本、执行计划
     */
    public static PendingChangeExecutor.Prepared<LifecycleProposalVO> milestone(
        Plan<MilestoneStatusImpactVO> plan, Action action) {
        var preview = plan.preview();
        LifecycleProposalVO proposal = switch (action) {
            case PAUSE -> new LifecycleProposalVO(null, null, null, preview, null, null);
            case RESUME -> new LifecycleProposalVO(null, null, null, null, preview, null);
            case CANCEL -> new LifecycleProposalVO(null, null, null, null, null, preview);
        };
        return new PendingChangeExecutor.Prepared<>(proposal.mapRefs(GoalLifecycleExecutors::idOnly),
            plan.target().boundVersions(), null, null,
            plan.execution());
    }

    private static PreviewRefVO idOnly(PreviewRefVO ref) {
        return new PreviewRefVO(ref.type(), ref.id(), null, false);
    }

    private static String refKey(PreviewRefVO ref) {
        return ref.type().name() + ":" + ref.id();
    }

    private final class LifecycleExecutor implements PendingChangeExecutor<Payload, LifecycleProposalVO> {
        private final Action action;

        private final boolean goal;

        LifecycleExecutor(Action action, boolean goal) {
            this.action = action;
            this.goal = goal;
        }

        @Override
        public PendingChangeType type() {
            return action.type(goal);
        }

        @Override
        public Class<Payload> payloadType() {
            return Payload.class;
        }

        @Override
        public Class<LifecycleProposalVO> previewType() {
            return LifecycleProposalVO.class;
        }

        @Override
        public Prepared<LifecycleProposalVO> prepare(Long targetId, Payload payload, Instant now) {
            return prepareWithExclusion(targetId, now, null, null);
        }

        @Override
        public Prepared<LifecycleProposalVO> prepareForReview(Long targetId, Payload payload, Instant now,
            long pendingId,
            LifecycleProposalVO original) {
            return prepareWithExclusion(targetId, now, pendingId, original.goalCancel());
        }

        @Override
        public List<LifecycleProposalVO> displayAll(List<LifecycleProposalVO> stored) {
            List<PreviewRefVO> ids = stored.stream().flatMap(proposal -> proposal.references().stream()).toList();
            Map<String, PreviewRefVO> resolved = references.read(ids).stream()
                .collect(Collectors.toMap(GoalLifecycleExecutors::refKey, Function.identity()));
            return stored.stream().map(proposal -> proposal.mapRefs(ref -> {
                PreviewRefVO current = resolved.get(refKey(ref));
                if (current == null) {
                    throw new IllegalStateException("缺少生命周期预览引用");
                }
                if (current.name() == null && !current.deleted()) {
                    throw new IllegalStateException("生命周期预览引用缺少对象或删除记录");
                }
                return current;
            })).toList();
        }

        private Prepared<LifecycleProposalVO> prepareWithExclusion(long targetId, Instant now, Long excluded,
            GoalStatusImpactVO originalCancellation) {
            if (goal) {
                return goal(core.goal(support.existingGoal(targetId), action, now, excluded, originalCancellation),
                    action);
            }
            return milestone(core.milestone(support.existingMilestone(targetId), action, now, excluded), action);
        }
    }
}
