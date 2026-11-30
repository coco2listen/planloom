package com.planloom.dayplan.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import org.springframework.http.HttpStatus;

/**
 * 日计划的 ID 解析及溢出诊断。
 *
 * @author silas
 * @since 2026-11-29
 */
public final class DayPlanIds {
    private DayPlanIds() {}

    public static long id(String raw) {
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException invalid) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "ID 超出有效范围");
        }
    }
}
