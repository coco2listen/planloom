package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;

/**
 * 作息例外的字段冲突中用于比较的时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"activityTag", "anchoredEnd", "anchoredStart", "endLocal", "startLocal"})
public record SlotValue(
        String startLocal, String endLocal, boolean anchoredStart, boolean anchoredEnd, PreviewRefVO activityTag) {}
