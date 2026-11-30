package com.planloom.pendingchange.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;

/**
 * 校验同时支持 Web 预览确认和 MCP 提议的变更字段。
 *
 * @author silas
 * @since 2026-11-29
 */
public final class MajorActionFields {
    private MajorActionFields() {}

    public static void validate(boolean mcp, String previewBasis, String aiNote, String supersedesPendingChangeId) {
        List<FieldError> errors = new ArrayList<>();
        if (mcp && previewBasis != null) {
            errors.add(new FieldError("previewBasis", "MCP 不允许提交此字段"));
        }
        if (!mcp) {
            if (previewBasis == null) {
                errors.add(new FieldError("previewBasis", "请先预览本次变更"));
            }
            if (aiNote != null) {
                errors.add(new FieldError("aiNote", "Web 不允许提交此字段"));
            }
            if (supersedesPendingChangeId != null) {
                errors.add(new FieldError("supersedesPendingChangeId", "Web 不允许提交此字段"));
            }
        }
        if (!errors.isEmpty()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请求字段无效",
                problem -> problem.setFieldErrors(errors));
        }
    }
}
