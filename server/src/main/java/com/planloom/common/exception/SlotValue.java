package com.planloom.common.exception;

/** 作息例外的字段冲突中用于比较的时段。 */
public record SlotValue(
        String startLocal, String endLocal, boolean anchoredStart, boolean anchoredEnd, PreviewRefVO activityTag) {}
