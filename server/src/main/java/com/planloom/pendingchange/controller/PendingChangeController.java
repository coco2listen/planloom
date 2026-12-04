package com.planloom.pendingchange.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.pendingchange.mapper.PendingChangeMapper.Filter;
import com.planloom.pendingchange.model.dto.RejectPendingChangeDTO;
import com.planloom.pendingchange.model.enums.PendingChangeAction;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.vo.PendingChangePageVO;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.pendingchange.service.PendingChangeService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.HashSet;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Web 审核与 Web、MCP 共用的待确认变更读取入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class PendingChangeController {
    private static final String ID = "[0-9]{1,19}";
    private static final String KEY = "Idempotency-Key";
    private final PendingChangeService changes;

    @McpTool("list_pending_changes")
    @Operation(summary = "读取待确认变更",
        description = "Newest first with an opaque cursor. Omitted status means PENDING. goalId selects changes of the "
            + "goal and its milestones.")
    @GetMapping("/pending-changes")
    public Result<PendingChangePageVO> listPendingChanges(
        @RequestParam(required = false) List<PendingChangeStatus> status,
        @RequestParam(required = false) PendingChangeTargetType targetType,
        @RequestParam(required = false) @Pattern(regexp = ID) String targetId,
        @RequestParam(required = false) @Pattern(regexp = ID) String goalId,
        @RequestParam(required = false) @Size(min = 1, max = 128) String before,
        @RequestParam(defaultValue = "20") @Min(1) @Max(50) int limit,
        HttpServletRequest request) {

        if ((targetType == null) != (targetId == null)) {
            throw invalid(targetType == null ? "targetType" : "targetId", "关联对象的类型和标识须同时提供");
        }
        if (invalidStatuses(status)) {
            throw invalid("status", "待确认变更筛选条件无效");
        }
        Filter filter = new Filter(status == null ? List.of(PendingChangeStatus.PENDING) : status,
            targetType, id(targetId), id(goalId));
        return Result.success(changes.list(filter, before, limit, SecurityConfig.isMcp(request)));
    }

    @McpTool("get_pending_change")
    @Operation(summary = "读取单个待确认变更",
        description = "By id; the status tells whether it was applied.")
    @GetMapping("/pending-changes/{pendingChangeId}")
    public Result<PendingChangeVO> getPendingChange(
        @PathVariable @Pattern(regexp = ID) String pendingChangeId, HttpServletRequest request) {
        return Result.success(changes.get(id(pendingChangeId), SecurityConfig.isMcp(request)));
    }

    @Operation(summary = "确认执行待确认变更",
        description = "Web only. Recomputes the impact through the executor of its change type and compares it with the "
            + "basis at proposal time. Equal: executes the business write and becomes APPLIED. Different: becomes "
            + "INVALIDATED with a reason, committed with its audit and idempotency records in the same "
            + "transaction, and still returns 200; the caller must show data.status (ticket 49 Q16). Temporarily "
            + "blocked (goal not active, missing evidence): 409, stays PENDING, no partial write.")
    @PostMapping("/pending-changes/{pendingChangeId}/confirm")
    public Result<PendingChangeVO> confirmPendingChange(
        @PathVariable @Pattern(regexp = ID) String pendingChangeId,
        @Nullable @RequestHeader(value = KEY, required = false) @Size(min = 1, max = 128) String key) {
        return Result.success(changes.review(id(pendingChangeId), PendingChangeAction.CONFIRM, null, key));
    }

    @Operation(summary = "拒绝待确认变更",
        description = "Web only; reason optional (02 Q16).")
    @PostMapping("/pending-changes/{pendingChangeId}/reject")
    public Result<PendingChangeVO> rejectPendingChange(
        @PathVariable @Pattern(regexp = ID) String pendingChangeId,
        @Nullable @RequestHeader(value = KEY, required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody RejectPendingChangeDTO input) {
        return Result.success(changes.review(id(pendingChangeId), PendingChangeAction.REJECT, input, key));
    }

    @Operation(summary = "重新校验待确认变更",
        description = "Web only. Same checks as confirmation without the business write: stays PENDING or becomes "
            + "INVALIDATED (02 Q12.4).")
    @PostMapping("/pending-changes/{pendingChangeId}/revalidate")
    public Result<PendingChangeVO> revalidatePendingChange(
        @PathVariable @Pattern(regexp = ID) String pendingChangeId,
        @Nullable @RequestHeader(value = KEY, required = false) @Size(min = 1, max = 128) String key) {
        return Result.success(changes.review(id(pendingChangeId), PendingChangeAction.REVALIDATE, null, key));
    }

    private static boolean invalidStatuses(List<PendingChangeStatus> status) {
        return status != null && (status.isEmpty() || new HashSet<>(status).size() != status.size());
    }

    private static BusinessException invalid(String field, String detail) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, detail,
            problem -> problem.setFieldErrors(List.of(new FieldError(field, detail))));
    }

    private static Long id(String value) {
        try {
            return value == null ? null : Long.valueOf(value);
        } catch (NumberFormatException error) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "标识无效");
        }
    }
}
