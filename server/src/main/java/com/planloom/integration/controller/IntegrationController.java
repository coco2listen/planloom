package com.planloom.integration.controller;

import com.planloom.common.result.Result;
import com.planloom.integration.model.dto.InstallIntegrationsDTO;
import com.planloom.integration.model.vo.IntegrationInstallResultVO;
import com.planloom.integration.model.vo.IntegrationStatusVO;
import com.planloom.integration.service.IntegrationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供初始化前也可访问的 Web AI 集成接口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class IntegrationController {
    private final IntegrationService service;

    @GetMapping("/integrations")
    public Result<IntegrationStatusVO> getIntegrationStatus(
        @RequestParam(name = "directory", required = false) String directory) {

        return Result.success(service.status(directory));
    }

    @PostMapping("/integrations/install")
    public Result<IntegrationInstallResultVO> installIntegrations(@Valid @RequestBody InstallIntegrationsDTO body) {

        return Result.success(service.install(body));
    }
}
