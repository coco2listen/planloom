package com.planloom.schedule.controller;

import com.planloom.common.result.Result;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.SaveScheduleTemplateDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagListVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ScheduleTemplateVO;
import com.planloom.schedule.service.ScheduleService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ScheduleController {
    private final ScheduleService schedule;

    @GetMapping("/schedule")
    public Result<SchedulePageVO> getSchedulePage() {

        return Result.success(schedule.page());
    }

    @GetMapping("/schedule/effective")
    public Result<EffectiveScheduleVO> getEffectiveSchedule(
        @NotNull @Valid @RequestParam(value = "from",
            required = true) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @NotNull @Valid @RequestParam(value = "to",
            required = true) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {

        return Result.success(schedule.effective(from, to));
    }

    @GetMapping("/activity-tags")
    public Result<ActivityTagListVO> listActivityTags(
        @Valid @RequestParam(value = "category", required = false) @Nullable ActivityTagCategory category,
        @Valid @RequestParam(value = "includeDisabled", required = false,
            defaultValue = "false") Boolean includeDisabled) {

        return Result.success(schedule.listTags(category, Boolean.TRUE.equals(includeDisabled)));
    }

    @PutMapping("/schedule/template")
    public Result<ScheduleTemplateVO> saveScheduleTemplate(
        @Valid @RequestBody SaveScheduleTemplateDTO request) {

        return Result.success(schedule.saveTemplate(request));
    }

    @PostMapping("/activity-tags")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ActivityTagVO> createActivityTag(
        @Valid @RequestBody CreateActivityTagDTO request) {

        return Result.success(schedule.createTag(request));
    }

    @PatchMapping("/activity-tags/{tagId}")
    public Result<ActivityTagVO> updateActivityTag(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
        @Valid @RequestBody UpdateActivityTagDTO request) {

        return Result.success(schedule.updateTag(id, request));
    }

    @PostMapping("/activity-tags/{tagId}/disable")
    public Result<ActivityTagVO> disableActivityTag(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id) {

        return Result.success(schedule.setTagEnabled(id, false));
    }

    @PostMapping("/activity-tags/{tagId}/enable")
    public Result<ActivityTagVO> enableActivityTag(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id) {

        return Result.success(schedule.setTagEnabled(id, true));
    }

    @PatchMapping("/schedule/settings")
    public Result<ScheduleSettingsVO> updateScheduleSettings(
        @Valid @RequestBody UpdateScheduleSettingsDTO request) {

        return Result.success(schedule.updateSettings(request));
    }

    @PostMapping("/schedule/exceptions")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ScheduleExceptionVO> createScheduleException(
        @Valid @RequestBody CreateScheduleExceptionDTO request) {

        return Result.success(schedule.createException(request));
    }

    @PutMapping("/schedule/exceptions/{exceptionId}")
    public Result<ScheduleExceptionVO> updateScheduleException(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("exceptionId") String id,
        @Valid @RequestBody UpdateScheduleExceptionDTO request) {

        return Result.success(schedule.updateException(id, request));
    }

    @DeleteMapping("/schedule/exceptions/{exceptionId}")
    public Result<Void> deleteScheduleException(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("exceptionId") String id) {

        schedule.deleteException(id);
        return Result.success(null);
    }
}
