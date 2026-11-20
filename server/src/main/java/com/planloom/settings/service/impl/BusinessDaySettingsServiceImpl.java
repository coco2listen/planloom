package com.planloom.settings.service.impl;

import static com.planloom.generated.model.ProblemCode.BUSINESS_DAY_CHANGE_INVALID;
import static com.planloom.generated.model.ProblemCode.BUSINESS_DAY_CHANGE_SCHEDULED;
import static com.planloom.generated.model.ProblemCode.PREVIEW_OUTDATED;
import static com.planloom.generated.model.ProblemCode.VALIDATION_FAILED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.generated.model.AffectedScheduleExceptionVO;
import com.planloom.generated.model.BusinessDayChangeBlockReason;
import com.planloom.generated.model.BusinessDayChangeDelayReason;
import com.planloom.generated.model.BusinessDayChangeDelayVO;
import com.planloom.generated.model.BusinessDayChangePreviewVO;
import com.planloom.generated.model.BusinessDayConfigVO;
import com.planloom.generated.model.BusinessDayFixingKind;
import com.planloom.generated.model.BusinessDayIntervalVO;
import com.planloom.generated.model.BusinessDaySettingsAction;
import com.planloom.generated.model.BusinessDaySettingsBlockReason;
import com.planloom.generated.model.BusinessDaySettingsBlockedActionVO;
import com.planloom.generated.model.BusinessDaySettingsVO;
import com.planloom.generated.model.PreviewBusinessDayChangeDTO;
import com.planloom.generated.model.ProposedBusinessDayConfigVO;
import com.planloom.generated.model.UpdateBusinessDaySettingsDTO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.mapper.BusinessDayMapper;
import com.planloom.settings.mapper.DayBoundarySettingMapper;
import com.planloom.settings.model.entity.DayBoundarySetting;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.service.BusinessDaySettingsService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class BusinessDaySettingsServiceImpl implements BusinessDaySettingsService {
    private static final String UPDATE = "updateBusinessDaySettings";
    private final Clock clock;
    private final BusinessDayServiceImpl businessDays;
    private final DayBoundarySettingMapper settings;
    private final BusinessDayMapper days;
    private final ScheduleService schedule;
    private final AuditService audit;

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void initializeDefaults(ZoneId zone, LocalTime boundary, long operationId, Instant now) {
        var day = now.atZone(zone).toLocalDate();
        if (now.isBefore(day.atTime(boundary).atZone(zone).toInstant())) {
            day = day.minusDays(1);
        }
        insertSetting(day, zone.getId(), boundary.toString(), operationId, now);
    }

    @Override
    public BusinessDaySettingsVO read(boolean mcp) {
        return read(mcp, clock.instant());
    }

    private BusinessDaySettingsVO read(boolean mcp, Instant now) {
        var today = businessDays.currentDate(now);
        var configs = businessDays.configurations();
        var current = BusinessDayServiceImpl.configuration(today, configs);
        var scheduled = scheduled(today, configs);
        var allowed = !mcp && scheduled == null ? List.of(BusinessDaySettingsAction.CHANGE)
                : List.<BusinessDaySettingsAction>of();
        var blocked = !mcp && scheduled != null
                ? List.of(new BusinessDaySettingsBlockedActionVO(
                        BusinessDaySettingsAction.CHANGE, BusinessDaySettingsBlockReason.SCHEDULED_CHANGE_EXISTS))
                : List.<BusinessDaySettingsBlockedActionVO>of();
        return new BusinessDaySettingsVO(view(current, now), scheduled == null ? null : view(scheduled, now),
                configs.stream().map(config -> view(config, now)).toList(),
                interval(businessDays.day(today)), interval(businessDays.day(today.plusDays(1))), allowed, blocked);
    }

    @Override
    public BusinessDayChangePreviewVO preview(PreviewBusinessDayChangeDTO request) {
        return preview(request.getBoundaryTime(), request.getZoneId(), clock.instant());
    }

    private BusinessDayChangePreviewVO preview(String boundary, String zoneId, Instant now) {
        if (boundary == null || !boundary.matches("([01][0-9]|2[0-3]):00")
                || !ZoneId.getAvailableZoneIds().contains(zoneId)) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "请选择有效的业务时区与整点日界");
        }
        var today = businessDays.currentDate(now);
        var configs = businessDays.configurations();
        var current = BusinessDayServiceImpl.configuration(today, configs);
        var currentVO = view(current, now);
        var scheduled = scheduled(today, configs);
        var reasons = new ArrayList<BusinessDayChangeBlockReason>();
        if (scheduled != null) {
            reasons.add(BusinessDayChangeBlockReason.SCHEDULED_CHANGE_EXISTS);
        }
        if (boundary.equals(current.getBoundaryTime()) && zoneId.equals(current.getZoneId())) {
            reasons.add(BusinessDayChangeBlockReason.NO_CHANGE);
        }

        var effectiveDate = today.plusDays(1);
        var delay = new BusinessDayChangeDelayVO(BusinessDayChangeDelayReason.CURRENT_DAY_STARTED);
        LocalDate lastDate = businessDays.lastFixedDate();
        if (lastDate != null && !lastDate.isBefore(effectiveDate)) {
            effectiveDate = lastDate.plusDays(1);
            int references = days.references(lastDate.toString());
            var kinds = new ArrayList<BusinessDayFixingKind>();
            var all = BusinessDayFixingKind.values();
            for (int i = 0; i < all.length; i++) {
                if ((references & (1 << i)) != 0) {
                    kinds.add(all[i]);
                }
            }
            delay = new BusinessDayChangeDelayVO(BusinessDayChangeDelayReason.BUSINESS_DAY_FIXED)
                    .lastFixedDate(lastDate).fixedBy(kinds);
        }

        var proposed = new ProposedBusinessDayConfigVO(boundary, zoneId, display(zoneId, now));
        var row = new DayBoundarySetting();
        row.setId(0L);
        row.setBoundaryTime(boundary);
        row.setZoneId(zoneId);
        LocalDate candidate = effectiveDate;
        row.setEffectiveFromDate(candidate.toString());
        var proposedSettings = new ArrayList<>(configs.stream().filter(config ->
                config.getEffectiveFromDate().compareTo(candidate.toString()) < 0).toList());
        proposedSettings.add(row);
        BusinessDayIntervalVO transition = null;
        List<AffectedScheduleExceptionVO> affected = List.of();
        String exceptionBasis = "";
        try {
            transition = interval(BusinessDayServiceImpl.calculated(candidate, proposedSettings));
            if (!transition.getStartAt().toInstant().isAfter(now)) {
                reasons.add(BusinessDayChangeBlockReason.INVALID_INTERVAL);
            }
            var evaluated = schedule.previewExceptions(candidate,
                    date -> BusinessDayServiceImpl.calculated(date, proposedSettings));
            affected = evaluated.exceptions();
            exceptionBasis = evaluated.basis();
        } catch (BusinessException invalid) {
            if (!reasons.contains(BusinessDayChangeBlockReason.INVALID_INTERVAL)) {
                reasons.add(BusinessDayChangeBlockReason.INVALID_INTERVAL);
            }
        }
        if (affected.stream().anyMatch(exception -> !exception.getValid())) {
            reasons.add(BusinessDayChangeBlockReason.SCHEDULE_EXCEPTION_INVALID);
        }
        boolean applicable = reasons.isEmpty();
        // 业务当前时刻仅用于派生日期，不参与预览依据。
        String basis = audit.previewBasis(UPDATE, List.of(boundary, zoneId, current.getId(), today, candidate,
                delay, reasons, exceptionBasis, transition == null ? "" : transition));
        return new BusinessDayChangePreviewVO(currentVO, proposed, applicable, applicable ? candidate : null,
                applicable ? transition : null, affected, reasons, basis).delay(delay);
    }

    @Override
    @Transactional
    public BusinessDaySettingsVO update(String key, UpdateBusinessDaySettingsDTO request) {
        var now = clock.instant();
        var replay = audit.replay(key, UPDATE, false, request, null, record -> read(false, now));
        if (replay != null) {
            return replay.body();
        }
        var current = read(false, now);
        var scheduled = current.getScheduled().orElse(null);
        if (scheduled != null) {
            throw new BusinessException(CONFLICT, BUSINESS_DAY_CHANGE_SCHEDULED, "已有待生效的业务日期设置",
                    problem -> problem.scheduledBusinessDayConfig(scheduled));
        }
        var preview = preview(request.getBoundaryTime(), request.getZoneId(), now);
        if (!preview.getPreviewBasis().equals(request.getPreviewBasis())) {
            throw new BusinessException(CONFLICT, PREVIEW_OUTDATED, "请重新预览业务日期设置");
        }
        if (!preview.getApplicable()) {
            throw new BusinessException(UNPROCESSABLE_ENTITY, BUSINESS_DAY_CHANGE_INVALID, "无法应用业务日期设置",
                    problem -> problem.businessDayChangeBlockingReasons(preview.getBlockingReasons()));
        }
        long operation = audit.operation(UPDATE, false, now);
        long setting = insertSetting(preview.getEffectiveFromDate().orElseThrow(), request.getZoneId(),
                request.getBoundaryTime(), operation, now);
        audit.record(key, UPDATE, false, request, null, 200, "DAY_BOUNDARY_SETTING", setting, operation, now);
        return read(false, now);
    }

    private long insertSetting(LocalDate date, String zoneId, String boundaryTime, long operationId, Instant now) {
        var row = new DayBoundarySetting();
        row.setEffectiveFromDate(date.toString());
        row.setBoundaryTime(boundaryTime);
        row.setZoneId(zoneId);
        row.setOperationId(operationId);
        row.setCreatedAt(now.toEpochMilli());
        settings.insert(row);
        return row.getId();
    }

    private static DayBoundarySetting scheduled(LocalDate date, List<DayBoundarySetting> configs) {
        return configs.stream().filter(config -> config.getEffectiveFromDate().compareTo(date.toString()) > 0)
                .findFirst().orElse(null);
    }

    private static BusinessDayIntervalVO interval(Day day) {
        return new BusinessDayIntervalVO(day.date(), day.start().atZone(day.zone()).toOffsetDateTime(),
                day.end().atZone(day.zone()).toOffsetDateTime(),
                Math.toIntExact(Duration.between(day.start(), day.end()).toMinutes()));
    }

    private static BusinessDayConfigVO view(DayBoundarySetting row, Instant now) {
        return new BusinessDayConfigVO(row.getBoundaryTime(), row.getZoneId(), display(row.getZoneId(), now),
                LocalDate.parse(row.getEffectiveFromDate()));
    }

    private static String display(String id, Instant now) {
        var zone = ZoneId.of(id);
        var offset = zone.getRules().getOffset(now).getId();
        return "UTC" + (offset.equals("Z") ? "+00:00" : offset) + " · "
                + zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE);
    }
}
