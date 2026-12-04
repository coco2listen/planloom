package com.planloom.repetition.model.vo;

import java.time.LocalDate;

/**
 * 计划快照引用的复习轮次及其到期日。
 *
 * @author silas
 * @since 2026-11-21
 */
public record ReviewRefVO(String reviewSequenceId, int round, LocalDate dueDate, String topic) {
}
