package com.planloom.common.exception;

/** 字段校验或写入限制的说明。 */
public record FieldError(String field, String message) {}
