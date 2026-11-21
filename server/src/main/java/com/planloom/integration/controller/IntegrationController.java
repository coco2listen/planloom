package com.planloom.integration.controller;

import com.planloom.common.result.Result;
import com.planloom.integration.model.dto.InstallIntegrationsDTO;
import com.planloom.integration.model.vo.IntegrationInstallResultVO;
import com.planloom.integration.model.vo.IntegrationStatusVO;
import com.planloom.integration.service.IntegrationService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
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

    /**
     * 读取客户端 MCP 与 Skill 的实时安装状态。
     *
     * @return 双客户端的状态或检查失败原因
     */
    @Operation(
        summary = "读取 AI 集成状态",
        description = "Web only. Live check through the installer status command with a timeout on every read, no cache "
            + "(ticket 52 Q11). A check that fails is UNKNOWN with its reason and is never inferred as not "
            + "installed. Never returns tokens, credentials or whole client configurations. Available before "
            + "initialization.")
    @GetMapping("/integrations")
    public Result<IntegrationStatusVO> getIntegrationStatus() {

        return Result.success(service.status());
    }

    /**
     * 安装所选项目并返回实际读回结果。
     *
     * @param body 所选客户端和安装项
     * @return 逐项安装结果与安装后检查状态
     * @throws com.planloom.common.exception.BusinessException 请求重复、已有安装执行中或无法取得任何结果
     */
    @Operation(
        summary = "安装 AI 集成",
        description = "Web only; no Idempotency-Key (ticket 52 Q4). Accepts only enumerated clients and kinds, never "
            + "paths or commands (13 Q18); runs the installer with recorded absolute paths and argument arrays, "
            + "with a timeout, serialized (a concurrent call returns 409 INTEGRATION_INSTALL_IN_PROGRESS). "
            + "Existing configuration is re-checked before writing; a same-name MCP server or Skill pointing "
            + "elsewhere is a CONFLICT and is never overwritten. Each item reports its own outcome (200 even "
            + "when some items fail); status is re-read after installing. 500 INTEGRATION_INSTALLER_UNAVAILABLE "
            + "only when no item could get a result. Claude Code stays installable but UNVERIFIED; evaluation "
            + "and acceptance use Codex only.")
    @PostMapping("/integrations/install")
    public Result<IntegrationInstallResultVO> installIntegrations(@Valid @RequestBody InstallIntegrationsDTO body) {

        return Result.success(service.install(body));
    }
}
