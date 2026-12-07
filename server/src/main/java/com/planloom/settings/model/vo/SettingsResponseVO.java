package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.SettingsEnums.BusinessDayExceptionIssueKind;
import com.planloom.settings.model.enums.SettingsEnums.DayAction;
import com.planloom.settings.model.enums.SettingsEnums.DayBlockReason;
import com.planloom.settings.model.enums.SettingsEnums.DayRelation;
import com.planloom.settings.model.enums.SettingsEnums.HealthServiceName;
import com.planloom.settings.model.enums.SettingsEnums.HealthStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public interface SettingsResponseVO {
    public record AppShellVO(
        @Valid LocalDate currentBusinessDate,
        String runningTimerRevision) {
    }

    public record BusinessDayConfigVO(
        @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String boundaryTime,
        @NotNull @Valid LocalDate effectiveFromDate,
        @NotNull String zoneDisplayName,
        @NotNull String zoneId) {
    }

    public record BusinessDayExceptionIssueVO(
        String end,
        @NotNull @Valid BusinessDayExceptionIssueKind kind,
        String start) {
    }

    public record BusinessDayIntervalVO(
        @NotNull @Valid LocalDate businessDate,
        @NotNull @Min(1) Integer durationMinutes,
        @NotNull @Valid OffsetDateTime endAt,
        @NotNull @Valid OffsetDateTime startAt) {
    }

    public record BusinessDaySettingsVO(
        @NotNull @Valid BusinessDayConfigVO configuration,
        @NotNull @Valid BusinessDayIntervalVO currentBusinessDay,
        @NotNull @Valid BusinessDayIntervalVO nextBusinessDay) {
    }

    public record BusinessDayVO(
        @NotNull List<DayAction> allowedActions,
        @NotNull List<@Valid DayBlockedActionVO> blockedActions,
        @NotNull @Valid LocalDate businessDate,
        @NotNull @Valid OffsetDateTime endAt,
        @NotNull Boolean planLayerFrozen,
        @NotNull @Valid DayRelation relation,
        @NotNull Boolean scheduleConfigured,
        @NotNull @Valid OffsetDateTime startAt,
        @NotNull String zoneId) {
    }

    public record DayBlockedActionVO(
        @NotNull @Valid DayAction action,
        @NotNull @Valid DayBlockReason reason) {
    }

    public record HealthVO(
        @NotNull Long pid,
        @NotNull HealthServiceName service,
        @NotNull @Valid HealthStatus status) {
    }

    public record TimeZoneListVO(
        @NotNull List<@Valid TimeZoneVO> items,
        @NotNull @Min(0) Integer total) {
    }

    public record TimeZoneVO(
        @NotNull String displayName,
        @NotNull Integer offsetMinutes,
        @NotNull String zoneId) {
    }
}
