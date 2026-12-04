package com.planloom.repetition.model.vo;

import java.time.LocalDate;

/**
 * 确认复习达标时预估的完成业务日期。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ReviewPassDateVO(LocalDate completionBusinessDate) {
}
