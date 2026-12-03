package com.planloom.audit.service;

import com.planloom.audit.model.enums.LastChange;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.exception.VersionConflictField;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;

/**
 * 一个实体的待提交字段。仅收集请求中出现的字段，并在写事务内核对和记录修订。
 *
 * @author silas
 * @since 2026-11-20
 */
public final class FieldEdits {
    private final List<Change<?>> changes = new ArrayList<>();

    public <T> T submit(String field, T before, T proposed) {
        return submitNullable(field, before, proposed == null ? JsonNullable.undefined() : JsonNullable.of(proposed));
    }

    public <T> T submitNullable(String field, T before, JsonNullable<T> proposed) {
        return submitNullable(field, before, proposed, FieldEdits::scalar);
    }

    public <T> T submitNullable(String field, T before, JsonNullable<T> proposed, Function<T, FieldValue> display) {
        return submitNullable(field, before, proposed, display, Function.identity());
    }

    public <T> T submitNullable(String field, T before, JsonNullable<T> proposed, Function<T, FieldValue> display,
        Function<T, ?> stored) {
        if (proposed == null || !proposed.isPresent()) {
            return before;
        }
        T value = proposed.get();
        changes.add(new Change<>(field, before, value, display, stored));
        return value;
    }

    public boolean changed() {
        return changes.stream().anyMatch(Change::changed);
    }

    public boolean changed(String field) {
        return changes.stream().anyMatch(change -> change.field().equals(field) && change.changed());
    }

    public void requireSubmitted() {
        if (changes.isEmpty()) {
            throw invalid("request", "至少需要提交一个修改字段");
        }
    }

    public void check(AuditService audit, String type, long id, long current, long base) {
        requireSubmitted();
        if (base > current) {
            throw invalid("baseVersion", "编辑版本晚于当前版本");
        }
        checkConflicts(audit, type, id, current, base);
    }

    public void check(AuditService audit, String type, long id, long current, long base, String invalidMessage) {
        if (changes.isEmpty() || base > current) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, invalidMessage);
        }
        checkConflicts(audit, type, id, current, base);
    }

    private void checkConflicts(AuditService audit, String type, long id, long current, long base) {
        if (base == current) {
            return;
        }
        List<VersionConflictField> conflicts = new ArrayList<>();
        for (Change<?> change : changes) {
            audit.source(type, id, change.field(), base).ifPresent(source -> conflicts.add(change.conflict(source)));
        }
        if (!conflicts.isEmpty()) {
            throw VersionConflict.failure("修改字段已有更新", current, VersionConflict.OperationEnum.MODIFY, conflicts);
        }
    }

    public void revise(AuditService audit, long operation, String type, long id, long version) {
        changes.stream().filter(Change::changed).forEach(
            change -> change.revise(audit, operation, type, id, version));
    }

    private static FieldValue scalar(Object value) {
        return switch (value) {
            case null -> null;
            case String text -> FieldValue.text(text);
            case Enum<?> constant -> FieldValue.enumValue(constant.name());
            case LocalDate date -> FieldValue.date(date);
            case Boolean flag -> FieldValue.bool(flag);
            case Integer number -> FieldValue.integer(number.longValue());
            case Long number -> FieldValue.integer(number);
            default ->
                throw new IllegalArgumentException("Unsupported revision value type " + value.getClass().getName());
        };
    }

    private static BusinessException invalid(String field, String message) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, message,
            problem -> problem.setFieldErrors(List.of(new FieldError(field, message))));
    }

    private record Change<T>(String field, T before, T after, Function<T, FieldValue> display, Function<T, ?> stored) {
        boolean changed() {
            return !Objects.equals(before, after);
        }

        FieldValue displayValue(T value) {
            return value == null ? null : display.apply(value);
        }

        void revise(AuditService audit, long operation, String type, long id, long version) {
            audit.revision(operation, type, id, version, field, before == null ? null : stored.apply(before),
                after == null ? null : stored.apply(after));
        }

        VersionConflictField conflict(LastChange source) {
            return VersionConflictField.modification(field, displayValue(before), displayValue(after), source);
        }
    }
}
