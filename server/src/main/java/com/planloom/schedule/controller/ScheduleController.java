package com.planloom.schedule.controller;

import com.planloom.common.result.Result;
import com.planloom.generated.api.ScheduleApi;
import com.planloom.generated.model.*;
import com.planloom.schedule.service.ScheduleService;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class ScheduleController implements ScheduleApi {
    private final ScheduleService schedule;

    @Override
    public ResponseEntity<Result<SchedulePageVO>> getSchedulePage(LocalDate date) {
        return ResponseEntity.ok(Result.success(schedule.page(date)));
    }

    @Override
    public ResponseEntity<Result<EffectiveScheduleVO>> getEffectiveSchedule(LocalDate from, LocalDate to) {
        return ResponseEntity.ok(Result.success(schedule.effective(from, to)));
    }

    @Override
    public ResponseEntity<Result<WeekTemplateVersionPageVO>> listScheduleVersions(String before, Integer limit) {
        return ResponseEntity.ok(Result.success(schedule.versionHistory(before, limit)));
    }

    @Override
    public ResponseEntity<Result<WeekTemplateVO>> getScheduleVersion(String id) {
        return ResponseEntity.ok(Result.success(schedule.version(id)));
    }

    @Override
    public ResponseEntity<Result<ActivityTagListVO>> listActivityTags(ActivityTagCategory category, Boolean includeDisabled) {
        return ResponseEntity.ok(Result.success(schedule.listTags(category, Boolean.TRUE.equals(includeDisabled))));
    }

    @Override
    public ResponseEntity<Result<WeekTemplatePreviewVO>> previewWeekTemplate(WeekTemplateDraftDTO request) {
        return ResponseEntity.ok(Result.success(schedule.preview(request)));
    }

    @Override
    public ResponseEntity<Result<WeekTemplateVersionVO>> saveWeekTemplate(String key, SaveWeekTemplateDTO request) {
        var result = schedule.saveTemplate(key, request);
        return ResponseEntity.status(result.status()).body(Result.success(result.body()));
    }

    @Override
    public ResponseEntity<Result<ActivityTagVO>> createActivityTag(String key, CreateActivityTagDTO request) {
        var result = schedule.createTag(key, request);
        return ResponseEntity.status(result.status()).body(Result.success(result.body()));
    }

    @Override
    public ResponseEntity<Result<ActivityTagVO>> updateActivityTag(String id, String key, UpdateActivityTagDTO request) {
        return ResponseEntity.ok(Result.success(schedule.updateTag(id, key, request)));
    }

    @Override
    public ResponseEntity<Result<ActivityTagVO>> disableActivityTag(String id, String key, VersionedActionDTO request) {
        return ResponseEntity.ok(Result.success(schedule.setTagEnabled(id, key, request, false)));
    }

    @Override
    public ResponseEntity<Result<ActivityTagVO>> enableActivityTag(String id, String key, VersionedActionDTO request) {
        return ResponseEntity.ok(Result.success(schedule.setTagEnabled(id, key, request, true)));
    }

    @Override
    public ResponseEntity<Result<ScheduleSettingsVO>> updateScheduleSettings(String key, UpdateScheduleSettingsDTO request) {
        return ResponseEntity.ok(Result.success(schedule.updateSettings(key, request)));
    }

    @Override
    public ResponseEntity<Result<ScheduleExceptionVO>> createScheduleException(String key, CreateScheduleExceptionDTO request) {
        return ResponseEntity.status(201).body(Result.success(schedule.createException(key, request)));
    }

    @Override
    public ResponseEntity<Result<ScheduleExceptionVO>> updateScheduleException(String id, String key, UpdateScheduleExceptionDTO request) {
        return ResponseEntity.ok(Result.success(schedule.updateException(id, key, request)));
    }

    @Override
    public ResponseEntity<Result<Void>> deleteScheduleException(String id, Long baseVersion, String key) {
        schedule.deleteException(id, key, baseVersion);
        return ResponseEntity.ok(Result.success(null));
    }
}
