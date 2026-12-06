package com.planloom.common.web;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.FieldError;
import java.util.List;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;

public final class RecordIds {
    private static final Pattern DECIMAL_ID = Pattern.compile("[0-9]{1,19}");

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

    public static long parseId(String value, Supplier<RuntimeException> onInvalid) {
        if (value != null && DECIMAL_ID.matcher(value).matches()) {
            try {
                return Long.parseLong(value);
            } catch (NumberFormatException ignored) {
                throw onInvalid.get();
            }
        }
        throw onInvalid.get();
    }
}
