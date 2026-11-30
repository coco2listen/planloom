package com.planloom.common.web;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.FieldError;
import java.util.List;
import org.springframework.http.HttpStatus;

/**
 * 执行与删除入口共用的记录标识解析。
 *
 * @author silas
 * @since 2026-11-29
 */
public final class RecordIds {
    private RecordIds() {}

    public static long recordId(String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException invalid) {
            String message = "记录标识超出允许范围";
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, message,
                problem -> problem.setFieldErrors(List.of(new FieldError("id", message))));
        }
    }
}
