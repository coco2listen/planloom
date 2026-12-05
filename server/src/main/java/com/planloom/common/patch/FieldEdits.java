package com.planloom.common.patch;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;

public final class FieldEdits {
    private final Set<String> submitted = new HashSet<>();
    private final Set<String> changed = new HashSet<>();

    public <T> T submit(String field, T before, T proposed) {
        return submitNullable(field, before, proposed == null ? JsonNullable.undefined() : JsonNullable.of(proposed));
    }

    public <T> T submitNullable(String field, T before, JsonNullable<T> proposed) {
        if (proposed == null || !proposed.isPresent()) {
            return before;
        }
        T value = proposed.get();
        submitted.add(field);
        if (!Objects.equals(before, value)) {
            changed.add(field);
        }
        return value;
    }

    public boolean changed() {
        return !changed.isEmpty();
    }

    public boolean changed(String field) {
        return changed.contains(field);
    }

    public void requireSubmitted() {
        if (submitted.isEmpty()) {
            String message = "至少需要提交一个修改字段";
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, message,
                problem -> problem.setFieldErrors(List.of(new FieldError("request", message))));
        }
    }
}
