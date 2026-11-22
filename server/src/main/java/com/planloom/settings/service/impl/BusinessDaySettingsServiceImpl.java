package com.planloom.settings.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.dayplan.mapper.DayPlanMapper;
import com.planloom.dayplan.mapper.DraftMapper;
import com.planloom.dayplan.model.entity.DayPlan;
import com.planloom.dayplan.model.entity.Draft;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.mapper.DayBoundarySettingMapper;
import com.planloom.settings.model.dto.PreviewBusinessDayChangeDTO;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.entity.DayBoundarySetting;
import com.planloom.settings.model.enums.BusinessDayChangeBlockReason;
import com.planloom.settings.model.enums.BusinessDayChangeDelayReason;
import com.planloom.settings.model.enums.BusinessDayFixingKind;
import com.planloom.settings.model.enums.BusinessDaySettingsAction;
import com.planloom.settings.model.enums.BusinessDaySettingsBlockReason;
import com.planloom.settings.model.vo.AffectedScheduleExceptionVO;
import com.planloom.settings.model.vo.BusinessDayChangeDelayVO;
import com.planloom.settings.model.vo.BusinessDayChangePreviewVO;
import com.planloom.settings.model.vo.BusinessDayConfigVO;
import com.planloom.settings.model.vo.BusinessDayIntervalVO;
import com.planloom.settings.model.vo.BusinessDaySettingsBlockedActionVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import com.planloom.settings.model.vo.ProposedBusinessDayConfigVO;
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
import static com.planloom.common.exception.ProblemCode.BUSINESS_DAY_CHANGE_INVALID;
import static com.planloom.common.exception.ProblemCode.BUSINESS_DAY_CHANGE_SCHEDULED;
import static com.planloom.common.exception.ProblemCode.PREVIEW_OUTDATED;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT;

/**
 * 评估日界与时区变更对业务日期和作息例外的影响，并校验预览依据后安排生效。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class BusinessDaySettingsServiceImpl implements BusinessDaySettingsService {
    /** 日界及时区更新使用的操作标识，参与幂等指纹与预览依据生成。 */
    private static final String UPDATE = "updateBusinessDaySettings";
    private final ReviewPassMapper passes;
    private final UnplannedActivityMapper activities;
    private final ExecutionSegmentMapper segments;
    private final DayPlanMapper plans;
    private final DraftMapper drafts;
    private final Clock clock;
    /** 业务日界接受的 24 小时制整点格式。 */
    private static final String WHOLE_HOUR = "([01][0-9]|2[0-3]):00";
    /** 固化业务日期的持久化列。 */
    private static final String BUSINESS_DATE_COLUMN = "business_date";
    /** 复习达标记录的完成业务日期列。 */
    private static final String COMPLETION_BUSINESS_DATE_COLUMN = "completion_business_date";

    private final BusinessDayServiceImpl businessDays;
    private final DayBoundarySettingMapper settings;

    private final ScheduleService schedule;
    private final AuditService audit;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void initializeDefaults(ZoneId zone, LocalTime boundary, long operationId, Instant now) {
        LocalDate day = now.atZone(zone).toLocalDate();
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
        LocalDate today = businessDays.currentDate(now);
        List<DayBoundarySetting> configs = businessDays.configurations();
        DayBoundarySetting current = BusinessDayServiceImpl.configuration(today, configs);
        DayBoundarySetting scheduled = businessDays.lastFixedDate() == null ? null : scheduled(today, configs);
        List<BusinessDaySettingsAction> allowed = !mcp && scheduled == null ? List.of(BusinessDaySettingsAction.CHANGE)
            : List.<BusinessDaySettingsAction>of();
        List<BusinessDaySettingsBlockedActionVO> blocked = !mcp && scheduled != null
            ? List.of(new BusinessDaySettingsBlockedActionVO(
                BusinessDaySettingsAction.CHANGE, BusinessDaySettingsBlockReason.SCHEDULED_CHANGE_EXISTS))
            : List.<BusinessDaySettingsBlockedActionVO>of();
        return new BusinessDaySettingsVO(allowed, blocked, view(current, now),
            interval(businessDays.day(today)), configs.stream().map(config -> view(config, now)).toList(),
            interval(businessDays.day(today.plusDays(1))), scheduled == null ? null : view(scheduled, now));
    }

    @Override
    public BusinessDayChangePreviewVO preview(PreviewBusinessDayChangeDTO request) {
        return preview(request.boundaryTime(), request.zoneId(), clock.instant());
    }

    /**
     * 选择晚于当前和已固化日期的生效候选日，并按候选配置重新解析过渡日及作息例外。 预览与提交共用这套计算，以便发现确认期间变化的业务事实。
     *
     * @param boundary 拟定的整点日界
     * @param zoneId 拟定的业务时区标识
     * @param now 此次请求采样的业务时刻
     * @return 含生效候选、阻断原因和预览依据的变更预览
     * @throws BusinessException 拟定设置不合法，或尚无可用于预览的当前配置
     */
    private BusinessDayChangePreviewVO preview(String boundary, String zoneId, Instant now) {
        if (boundary == null || !boundary.matches(WHOLE_HOUR)
            || !ZoneId.getAvailableZoneIds().contains(zoneId)) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "请选择有效的业务时区与整点日界");
        }
        LocalDate today = businessDays.currentDate(now);
        List<DayBoundarySetting> configs = businessDays.configurations();
        DayBoundarySetting current = BusinessDayServiceImpl.configuration(today, configs);
        BusinessDayConfigVO currentVO = view(current, now);
        DayBoundarySetting scheduled = businessDays.lastFixedDate() == null ? null : scheduled(today, configs);
        ArrayList<BusinessDayChangeBlockReason> reasons = new ArrayList<>();
        if (scheduled != null) {
            reasons.add(BusinessDayChangeBlockReason.SCHEDULED_CHANGE_EXISTS);
        }
        if (boundary.equals(current.getBoundaryTime()) && zoneId.equals(current.getZoneId())) {
            reasons.add(BusinessDayChangeBlockReason.NO_CHANGE);
        }

        LocalDate lastDate = businessDays.lastFixedDate();
        boolean replaceInitial = lastDate == null;
        LocalDate effectiveDate = today.plusDays(1);
        LocalDate delayedFrom = lastDate != null && !lastDate.isBefore(effectiveDate) ? lastDate : null;
        LocalDate candidate = replaceInitial ? proposedToday(now, zoneId, boundary)
            : delayedFrom == null ? effectiveDate : delayedFrom.plusDays(1);
        BusinessDayChangeDelayVO delay = replaceInitial
            ? new BusinessDayChangeDelayVO(null, null, BusinessDayChangeDelayReason.INITIAL_REPLACEMENT)
            : delay(delayedFrom);

        ProposedBusinessDayConfigVO proposed = new ProposedBusinessDayConfigVO(boundary, display(zoneId, now), zoneId);
        DayBoundarySetting row = new DayBoundarySetting();
        row.setId(0L);
        row.setBoundaryTime(boundary);
        row.setZoneId(zoneId);
        row.setEffectiveFromDate(candidate.toString());
        ArrayList<DayBoundarySetting> proposedSettings = new ArrayList<>();
        if (!replaceInitial) {
            proposedSettings.addAll(configs.stream()
                .filter(config -> config.getEffectiveFromDate().compareTo(candidate.toString()) < 0).toList());
        }
        proposedSettings.add(row);
        BusinessDayIntervalVO transition = null;
        List<AffectedScheduleExceptionVO> affected = List.of();
        String exceptionBasis = "";
        try {
            transition = interval(BusinessDayServiceImpl.calculated(candidate, proposedSettings));
            if (!replaceInitial && !transition.startAt().toInstant().isAfter(now)) {
                reasons.add(BusinessDayChangeBlockReason.INVALID_INTERVAL);
            }
            ScheduleService.ExceptionImpact evaluated = schedule.previewExceptions(
                replaceInitial ? null : candidate, now,
                date -> BusinessDayServiceImpl.calculated(date, proposedSettings));
            affected = evaluated.exceptions();
            exceptionBasis = evaluated.basis();
        } catch (BusinessException invalid) {
            if (!reasons.contains(BusinessDayChangeBlockReason.INVALID_INTERVAL)) {
                reasons.add(BusinessDayChangeBlockReason.INVALID_INTERVAL);
            }
        }
        if (affected.stream().anyMatch(exception -> !exception.valid())) {
            reasons.add(BusinessDayChangeBlockReason.SCHEDULE_EXCEPTION_INVALID);
        }
        boolean applicable = reasons.isEmpty();
        // 业务当前时刻仅用于派生日期，不参与预览依据。
        String basis = audit.previewBasis(UPDATE, List.of(
            boundary,
            zoneId,
            current.getId(),
            today,
            candidate,
            delay,
            reasons,
            exceptionBasis,
            transition == null ? "" : transition));
        return new BusinessDayChangePreviewVO(
            affected, applicable, reasons, currentVO, delay, applicable ? candidate : null,
            basis, proposed, applicable ? transition : null);
    }

    private BusinessDayChangeDelayVO delay(LocalDate lastDate) {
        if (lastDate == null) {
            return new BusinessDayChangeDelayVO(null, null, BusinessDayChangeDelayReason.CURRENT_DAY_STARTED);
        }
        String date = lastDate.toString();
        List<BusinessDayFixingKind> kinds = new ArrayList<>();
        if (drafts.exists(Wrappers.<Draft>query().eq(BUSINESS_DATE_COLUMN, date))) {
            kinds.add(BusinessDayFixingKind.DRAFT);
        }
        if (plans.exists(Wrappers.<DayPlan>query().eq(BUSINESS_DATE_COLUMN, date))) {
            kinds.add(BusinessDayFixingKind.FORMAL_PLAN);
        }
        if (segments.exists(Wrappers.<ExecutionSegment>query().eq(BUSINESS_DATE_COLUMN, date))) {
            kinds.add(BusinessDayFixingKind.EXECUTION_SEGMENT);
        }
        if (activities.exists(Wrappers.<UnplannedActivity>query().eq(BUSINESS_DATE_COLUMN, date))) {
            kinds.add(BusinessDayFixingKind.UNPLANNED_ACTIVITY);
        }
        if (passes.exists(Wrappers.<ReviewPass>query().eq(COMPLETION_BUSINESS_DATE_COLUMN, date))) {
            kinds.add(BusinessDayFixingKind.REVIEW_PASS);
        }
        return new BusinessDayChangeDelayVO(kinds, lastDate, BusinessDayChangeDelayReason.BUSINESS_DAY_FIXED);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public BusinessDaySettingsVO update(String key, UpdateBusinessDaySettingsDTO request) {
        Instant now = clock.instant();
        AuditService.Replay<BusinessDaySettingsVO> replay =
            audit.replay(key, UPDATE, false, request, null, record -> read(false, now));
        if (replay != null) {
            return replay.body();
        }
        BusinessDaySettingsVO current = read(false, now);
        BusinessDayConfigVO scheduled = current.scheduled();
        if (scheduled != null) {
            throw new BusinessException(CONFLICT, BUSINESS_DAY_CHANGE_SCHEDULED, "已有待生效的业务日期设置",
                problem -> problem.setScheduledBusinessDayConfig(scheduled));
        }
        BusinessDayChangePreviewVO preview = preview(request.boundaryTime(), request.zoneId(), now);
        if (!preview.previewBasis().equals(request.previewBasis())) {
            throw new BusinessException(CONFLICT, PREVIEW_OUTDATED, "请重新预览业务日期设置");
        }
        if (!preview.applicable()) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, BUSINESS_DAY_CHANGE_INVALID, "无法应用业务日期设置",
                problem -> problem.setBusinessDayChangeBlockingReasons(preview.blockingReasons()));
        }
        long operation = audit.operation(UPDATE, false, now);
        long setting;
        if (preview.delay().reason() == BusinessDayChangeDelayReason.INITIAL_REPLACEMENT) {
            DayBoundarySetting initial = businessDays.configurations().getFirst();
            settings.delete(Wrappers.<DayBoundarySetting>query().ne("id", initial.getId()));
            setting = initial.getId();
            initial.setEffectiveFromDate(preview.effectiveFromDate().toString());
            initial.setBoundaryTime(request.boundaryTime());
            initial.setZoneId(request.zoneId());
            initial.setOperationId(operation);
            initial.setCreatedAt(now.toEpochMilli());
            settings.updateById(initial);
        } else {
            setting = insertSetting(preview.effectiveFromDate(), request.zoneId(),
                request.boundaryTime(), operation, now);
        }
        schedule.reanchorPendingSchedule(now);
        audit.record(key, UPDATE, false, request, null, 200, "DAY_BOUNDARY_SETTING", setting, operation, now);
        return read(false, now);
    }

    private static LocalDate proposedToday(Instant now, String zoneId, String boundary) {
        ZoneId zone = ZoneId.of(zoneId);
        LocalDate date = now.atZone(zone).toLocalDate();
        Instant start = date.atTime(LocalTime.parse(boundary)).atZone(zone).toInstant();
        return now.isBefore(start) ? date.minusDays(1) : date;
    }

    private long insertSetting(LocalDate date, String zoneId, String boundaryTime, long operationId, Instant now) {
        DayBoundarySetting row = new DayBoundarySetting();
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
        return new BusinessDayIntervalVO(day.date(),
            Math.toIntExact(Duration.between(day.start(), day.end()).toMinutes()),
            day.end().atZone(day.zone()).toOffsetDateTime(), day.start().atZone(day.zone()).toOffsetDateTime());
    }

    private static BusinessDayConfigVO view(DayBoundarySetting row, Instant now) {
        return new BusinessDayConfigVO(row.getBoundaryTime(), LocalDate.parse(row.getEffectiveFromDate()),
            display(row.getZoneId(), now), row.getZoneId());
    }

    private static String display(String id, Instant now) {
        ZoneId zone = ZoneId.of(id);
        String offset = zone.getRules().getOffset(now).getId();
        return "UTC" + (offset.equals("Z") ? "+00:00" : offset) + " · "
            + zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE);
    }
}
