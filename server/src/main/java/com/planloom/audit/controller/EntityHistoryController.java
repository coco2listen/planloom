package com.planloom.audit.controller;

import com.planloom.audit.model.enums.HistoryEntityType;
import com.planloom.audit.model.vo.HistoryPageVO;
import com.planloom.audit.service.EntityHistoryService;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 读取对象的变更历史。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class EntityHistoryController {
    private final EntityHistoryService history;

    /**
     * 分页读取对象的变更历史。
     * 
     * @param entityType 对象类型
     * @param entityId 对象标识
     * @param before 游标
     * @param limit 分页大小
     * @return 分页历史
     */
    @Operation(summary = "分页读取对象的变更历史",
        description = "Change history of one business object (ticket 51 Q10–Q14), newest first by occurredAt then operationId, opaque cursor. One entry per operation record; sources are the existing audit and business facts (field revisions in scope, proposals targeting the object, attribution corrections, review passes, owned deletion records), merged by operation id. GOAL covers its phases, milestones, outcome conditions and evidence; TASK covers moves of child tasks into and out of it, decided by the parent revisions at the time. getGoalDetail and getTaskDetail recentHistory are the first two entries of the same stream. 404 when neither the object nor any history exists (a schedule exception deleted as configuration keeps its history); 410 RESOURCE_DELETED when a whole-row permanent deletion record exists. Never restores permanently deleted content.")
    @McpTool("list_entity_history")
    @GetMapping("/history/{entityType}/{entityId}")
    public Result<HistoryPageVO> listEntityHistory(
        @PathVariable HistoryEntityType entityType,
        @PathVariable @Pattern(regexp = "([0-9]{1,19}|current)") String entityId,
        @RequestParam(required = false) String before,
        @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {

        return Result.success(history.page(entityType, entityId, before, limit));
    }
}
