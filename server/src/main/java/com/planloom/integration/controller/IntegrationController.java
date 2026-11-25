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

    /**
     * 读取客户端 MCP 与 Skill 的实时安装状态。
     *
     * @param directory 待校验目录，省略时使用已记录目录
     * @return 双客户端的状态或检查失败原因，以及当前安装源版本
     */
    @Operation(
        summary = "读取 AI 集成状态",
        description = "Web only. Checks the supplied project directory, or the single recorded directory when omitted, "
            + "and reads live project installation status. With no directory selected, the response has null paths. "
            + "An unreadable integration status is UNKNOWN. Includes the effective local release version independently "
            + "of client status. Never returns credentials or whole client configurations. Available before initialization.")
    @GetMapping("/integrations")
    public Result<IntegrationStatusVO> getIntegrationStatus(
        @RequestParam(name = "directory", required = false) String directory) {

        return Result.success(service.status(directory));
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
        description = "Web only; no Idempotency-Key. Validates the project directory again under the installer lock. "
            + "A same-name MCP server or Skill pointing elsewhere is a CONFLICT and is never overwritten. "
            + "Each item reports its own outcome and status is re-read after installing. Records one directory "
            + "and leaves earlier project files in place. Claude Code compatibility remains UNVERIFIED.")
    @PostMapping("/integrations/install")
    public Result<IntegrationInstallResultVO> installIntegrations(@Valid @RequestBody InstallIntegrationsDTO body) {

        return Result.success(service.install(body));
    }
}
