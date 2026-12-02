package com.planloom.execution.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.execution.model.dto.RecordActivityResultDTO;
import com.planloom.execution.model.dto.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.CreatePlanItemSegmentDTO;
import com.planloom.execution.model.dto.CreateQuickFeedbackDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivitySegmentDTO;
import com.planloom.execution.model.dto.UpdateExecutionSegmentDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.UpdateQuickFeedbackDTO;
import com.planloom.execution.model.dto.UpdateUnplannedActivityDTO;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.LocalDate;

/**
 * 把可读回的执行写入操作与其幂等作用范围及请求类型绑定。
 *
 * @param <S> 作用范围类型
 * @param <R> 请求类型
 * @author silas
 * @since 2026-11-29
 */
public final class ExecutionWriteOperation<S, R> {
    /** 核实 createUnplannedActivity 的已提交结果。 */
    public static final ExecutionWriteOperation<LocalDate, CreateUnplannedActivityDTO> CREATE_UNPLANNED_ACTIVITY =
        new ExecutionWriteOperation<>("createUnplannedActivity");

    /** 核实 updateUnplannedActivity 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, UpdateUnplannedActivityDTO> UPDATE_UNPLANNED_ACTIVITY =
        new ExecutionWriteOperation<>("updateUnplannedActivity");

    /** 核实 recordActivityResult 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, RecordActivityResultDTO> RECORD_ACTIVITY_RESULT =
        new ExecutionWriteOperation<>("recordActivityResult");

    /** 核实 completePlanItemWithTask 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, CompletePlanItemWithTaskDTO> COMPLETE_PLAN_ITEM_WITH_TASK =
        new ExecutionWriteOperation<>("completePlanItemWithTask");

    /** 核实 confirmReviewPass 的已提交结果。 */
    public static final ExecutionWriteOperation<ReviewRoundKey, ConfirmReviewPassDTO> CONFIRM_REVIEW_PASS =
        new ExecutionWriteOperation<>("confirmReviewPass");

    /** 核实 updatePlanItemExecution 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, UpdatePlanItemExecutionDTO> UPDATE_PLAN_ITEM_EXECUTION =
        new ExecutionWriteOperation<>("updatePlanItemExecution");

    /** 核实 updatePlanItemExecutionStatus 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, UpdateExecutionStatusDTO> UPDATE_PLAN_ITEM_EXECUTION_STATUS =
        new ExecutionWriteOperation<>("updatePlanItemExecutionStatus");

    /** 核实 createPlanItemExecutionSegment 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, CreatePlanItemSegmentDTO> CREATE_PLAN_ITEM_EXECUTION_SEGMENT =
        new ExecutionWriteOperation<>("createPlanItemExecutionSegment");

    /** 核实 createUnplannedActivityExecutionSegment 的已提交结果。 */
    public static final ExecutionWriteOperation<Long,
        CreateUnplannedActivitySegmentDTO> CREATE_UNPLANNED_ACTIVITY_EXECUTION_SEGMENT =
            new ExecutionWriteOperation<>("createUnplannedActivityExecutionSegment");

    /** 核实 updateExecutionSegment 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, UpdateExecutionSegmentDTO> UPDATE_EXECUTION_SEGMENT =
        new ExecutionWriteOperation<>("updateExecutionSegment");

    /** 核实 createQuickFeedback 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, CreateQuickFeedbackDTO> CREATE_QUICK_FEEDBACK =
        new ExecutionWriteOperation<>("createQuickFeedback");

    /** 核实 updateQuickFeedback 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, UpdateQuickFeedbackDTO> UPDATE_QUICK_FEEDBACK =
        new ExecutionWriteOperation<>("updateQuickFeedback");

    /** 核实 voidQuickFeedback 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, VersionedActionDTO> VOID_QUICK_FEEDBACK =
        new ExecutionWriteOperation<>("voidQuickFeedback");

    /** 核实 restoreQuickFeedback 的已提交结果。 */
    public static final ExecutionWriteOperation<Long, VersionedActionDTO> RESTORE_QUICK_FEEDBACK =
        new ExecutionWriteOperation<>("restoreQuickFeedback");

    private final String operationId;

    private ExecutionWriteOperation(String operationId) {
        this.operationId = operationId;
    }

    /**
     * @return 幂等记录使用的操作名称
     */
    public String operationId() {
        return operationId;
    }
}
