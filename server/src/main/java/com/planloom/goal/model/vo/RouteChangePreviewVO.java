package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Phase;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import java.util.List;
import java.util.function.UnaryOperator;

/**
 * 原始路线编辑、受影响后继及模拟后的路线。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RouteChangePreviewVO(String previewBasis, List<RouteEditPreviewVO> edits,
    List<SuccessorImpactVO> successorImpacts, List<RoutePhaseVO> resultingRoute, int affectedTaskCount,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) @JsonSetter(nulls = Nulls.SET) List<RouteTaskEditVO> taskEdits) {

    public RouteChangePreviewVO {
        taskEdits = taskEdits == null ? List.of() : List.copyOf(taskEdits);
    }

    /**
     * 重大路线变更提议的类型化响应字段块。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ProposalVO(RouteChangePreviewVO routeChange) implements PendingChangePreviewVO {
        /**
         * @param transform 引用映射
         * @return 映射后的路线预览
         */
        public ProposalVO mapRefs(UnaryOperator<PreviewRefVO> transform) {
            List<RouteEditPreviewVO> edits = routeChange.edits().stream()
                .map(edit -> edit.mapRefs(transform)).toList();
            List<SuccessorImpactVO> successors = routeChange.successorImpacts().stream()
                .map(item -> new SuccessorImpactVO(transform.apply(item.phase()),
                    item.unblockedBy().stream().map(transform).toList(), item.stillWaitingFor().stream()
                        .map(transform).toList()))
                .toList();
            List<RoutePhaseVO> route = routeChange.resultingRoute().stream()
                .map(item -> new RoutePhaseVO(transform.apply(item.phase()), item.status(),
                    item.predecessors().stream().map(transform).toList()))
                .toList();
            return new ProposalVO(new RouteChangePreviewVO(previewBasis(), edits, successors, route,
                routeChange.affectedTaskCount(),
                routeChange.taskEdits().stream().map(item -> item.mapRefs(transform)).toList()));
        }

        @Override
        public String previewBasis() {
            return routeChange.previewBasis();
        }
    }

    /**
     * 路线编辑的类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Kind {
        /** 新增阶段。 */
        ADD_PHASE,
        /** 取消并确认跳过阶段。 */
        CANCEL_PHASE,
        /** 新增阶段先后关系。 */
        ADD_PRECEDENCE,
        /** 移除阶段先后关系。 */
        REMOVE_PRECEDENCE,
        /** 替换阶段退出条件。 */
        REPLACE_PHASE_EXIT_CONDITIONS,
        /** 替换里程碑成果条件。 */
        REPLACE_MILESTONE_CONDITIONS,
        /** 移动里程碑。 */
        MOVE_MILESTONE,
        /** 新增由目标或现有父任务归属的工作。 */
        ADD_TASK,
        /** 修改任务范围或完成标准。 */
        UPDATE_TASK_SCOPE,
        /** 取消任务并保留执行。 */
        CANCEL_TASK
    }

    /**
     * 一项编辑中涉及的对象和前后值。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record RouteEditPreviewVO(Kind kind, @JsonSetter(nulls = Nulls.SET) PreviewRefVO phase,
        @JsonSetter(nulls = Nulls.SET) PreviewRefVO milestone, @JsonSetter(nulls = Nulls.SET) PreviewRefVO predecessor,
        @JsonSetter(nulls = Nulls.SET) PreviewRefVO successor, @JsonSetter(nulls = Nulls.SET) String newPhaseName,
        @JsonSetter(nulls = Nulls.SET) PreviewRefVO fromPhase, @JsonSetter(nulls = Nulls.SET) PreviewRefVO toPhase,
        List<ConditionPairVO> conditionsBefore, List<ConditionPairVO> conditionsAfter) {

        private RouteEditPreviewVO mapRefs(UnaryOperator<PreviewRefVO> transform) {
            return new RouteEditPreviewVO(kind, optional(phase, transform), optional(milestone, transform),
                optional(predecessor, transform), optional(successor, transform), newPhaseName,
                optional(fromPhase, transform), optional(toPhase, transform),
                conditionsBefore.stream().map(item -> item.mapRefs(transform)).toList(),
                conditionsAfter.stream().map(item -> item.mapRefs(transform)).toList());
        }

        private static PreviewRefVO optional(PreviewRefVO ref, UnaryOperator<PreviewRefVO> transform) {
            return ref == null ? null : transform.apply(ref);
        }
    }

    /** 任务改动对当前工作、继承关系及各目标的影响。 */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record RouteTaskEditVO(Kind kind, PreviewRefVO task, @JsonSetter(nulls = Nulls.SET) PreviewRefVO parent,
        List<PreviewRefVO> affectedGoals, List<PreviewRefVO> dependentTasks,
        @JsonSetter(nulls = Nulls.SET) String scopeBefore, @JsonSetter(nulls = Nulls.SET) String scopeAfter,
        @JsonSetter(nulls = Nulls.SET) String criteriaBefore, @JsonSetter(nulls = Nulls.SET) String criteriaAfter,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) @JsonSetter(nulls = Nulls.SET) List<
            PreviewRefVO> blockedDescendants) {

        public RouteTaskEditVO {
            blockedDescendants = blockedDescendants == null ? List.of() : List.copyOf(blockedDescendants);
        }

        private RouteTaskEditVO mapRefs(UnaryOperator<PreviewRefVO> transform) {
            return new RouteTaskEditVO(kind, transform.apply(task), RouteEditPreviewVO.optional(parent, transform),
                affectedGoals.stream().map(transform).toList(), dependentTasks.stream().map(transform).toList(),
                scopeBefore, scopeAfter, criteriaBefore, criteriaAfter,
                blockedDescendants.stream().map(transform).toList());
        }
    }

    /**
     * 条件内容及其可空的引用里程碑。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ConditionPairVO(String content,
        @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) PreviewRefVO referencedMilestone) {

        private ConditionPairVO mapRefs(UnaryOperator<PreviewRefVO> transform) {
            return new ConditionPairVO(content, RouteEditPreviewVO.optional(referencedMilestone, transform));
        }
    }

    /**
     * 取消阶段后，直接后继不再等待与仍需等待的阶段。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record SuccessorImpactVO(PreviewRefVO phase, List<PreviewRefVO> unblockedBy,
        List<PreviewRefVO> stillWaitingFor) {
    }

    /**
     * 模拟后路线中的阶段及其直接前驱。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record RoutePhaseVO(PreviewRefVO phase, Phase.Status status, List<PreviewRefVO> predecessors) {
    }
}
