package com.planloom.common.web;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;

/**
 * 目标和任务列表共用的查询参数读取规则。
 *
 * @author silas
 * @since 2026-11-29
 */
public final class ListQueryParameters {
    /** 日期参数的传输格式。 */
    private static final Pattern DATE_PATTERN = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");

    private ListQueryParameters() {}

    public static String scalar(MultiValueMap<String, String> query, String key) {
        List<String> values = query.get(key);
        if (values == null) {
            return null;
        }
        if (values.size() != 1 || values.getFirst().isEmpty()) {
            throw invalid(key);
        }
        return values.getFirst();
    }

    public static LocalDate date(MultiValueMap<String, String> query, String key) {
        String value = scalar(query, key);
        if (value == null) {
            return null;
        }
        try {
            if (!DATE_PATTERN.matcher(value).matches()) {
                throw invalid(key);
            }
            return LocalDate.parse(value);
        } catch (DateTimeParseException error) {
            throw invalid(key);
        }
    }

    public static <E extends Enum<E>> E enumValue(MultiValueMap<String, String> query, String key, Class<E> type,
        E fallback) {
        String value = scalar(query, key);
        return value == null ? fallback : fromEnum(key, type, value);
    }

    public static <E extends Enum<E>> List<E> enumList(MultiValueMap<String, String> query, String key,
        Class<E> type) {
        List<String> values = query.get(key);
        if (values == null) {
            return List.of();
        }
        if (values.isEmpty() || Set.copyOf(values).size() != values.size()) {
            throw invalid(key);
        }
        return values.stream().map(value -> fromEnum(key, type, value)).toList();
    }

    private static <E extends Enum<E>> E fromEnum(String key, Class<E> type, String value) {
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException error) {
            throw invalid(key);
        }
    }

    public static BusinessException invalid(String field) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请求参数不合法",
            problem -> problem.setFieldErrors(List.of(new FieldError(field, "参数无效"))));
    }
}
