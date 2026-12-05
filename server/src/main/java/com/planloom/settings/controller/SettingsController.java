package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.vo.AppShellVO;
import com.planloom.settings.model.vo.BusinessDaySettingsOutcomeVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import com.planloom.settings.model.vo.HealthVO;
import com.planloom.settings.model.vo.TimeZoneListVO;
import com.planloom.settings.service.BusinessDaySettingsService;
import com.planloom.settings.service.RuntimeSettingsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供健康检查、顶栏与时区查询，以及业务日界和业务时区的读取与变更。
 *
 * @author silas
 * @since 2026-11-20
 */
@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class SettingsController {
    private final RuntimeSettingsService runtime;
    private final BusinessDaySettingsService settings;

    /**
     * 检查本地服务是否可用。
     *
     * @return 进程标识与健康状态
     */
    @GetMapping("/health")
    public Result<HealthVO> getHealth() {

        return Result.success(runtime.health());
    }

    @GetMapping("/app-shell")
    public Result<AppShellVO> getAppShell(
        @RequestParam(name = "includeRunningTimer", defaultValue = "false") boolean includeRunningTimer) {

        return Result.success(runtime.appShell(includeRunningTimer));
    }

    /**
     * 列出业务日期设置表单可选的业务时区。
     *
     * @return 时区标识、中文显示名称及查询时刻的偏移
     */
    @GetMapping("/time-zones")
    public Result<TimeZoneListVO> listTimeZones() {

        return Result.success(runtime.timeZones());
    }

    @GetMapping("/settings/business-day")
    public Result<BusinessDaySettingsVO> getBusinessDaySettings() {

        return Result.success(settings.read());
    }

    @PutMapping("/settings/business-day")
    public Result<BusinessDaySettingsOutcomeVO> updateBusinessDaySettings(
        @Valid @RequestBody UpdateBusinessDaySettingsDTO body) {

        return Result.success(settings.update(body));
    }

}
