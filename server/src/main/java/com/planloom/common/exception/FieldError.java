package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;

/**
 * 字段校验或写入限制的说明。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"field", "message"})
public record FieldError(String field, String message) {
}
