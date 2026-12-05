package com.planloom.integration.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.integration.model.dto.InstallIntegrationsDTO;
import com.planloom.integration.model.enums.IntegrationCheckFailureReason;
import com.planloom.integration.model.enums.IntegrationClient;
import com.planloom.integration.model.enums.IntegrationCompatibility;
import com.planloom.integration.model.enums.IntegrationState;
import com.planloom.integration.model.enums.ProgramState;
import com.planloom.integration.model.vo.IntegrationClientStatusVO;
import com.planloom.integration.model.vo.IntegrationInstallResultVO;
import com.planloom.integration.model.vo.IntegrationStatusVO;
import com.planloom.integration.model.vo.McpIntegrationStatusVO;
import com.planloom.integration.model.vo.SkillIntegrationStatusVO;
import com.planloom.integration.service.IntegrationService;
import java.time.Clock;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class IntegrationServiceImpl implements IntegrationService {
    private static final int EXPECTED_SKILLS = 2;
    private final Clock clock;

    @Override
    public IntegrationStatusVO status(String directory) {
        return new IntegrationStatusVO(List.of(
            unknownClient(IntegrationClient.CODEX, IntegrationCompatibility.VERIFIED),
            unknownClient(IntegrationClient.CLAUDE_CODE, IntegrationCompatibility.UNVERIFIED)),
            clock.instant(), null, null, null);
    }

    @Override
    public IntegrationInstallResultVO install(InstallIntegrationsDTO body) {
        throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTEGRATION_INSTALLER_UNAVAILABLE,
            "请在 AI 客户端配置 Planloom MCP 和 Skill。");
    }

    private IntegrationClientStatusVO unknownClient(IntegrationClient client, IntegrationCompatibility compatibility) {
        IntegrationCheckFailureReason reason = IntegrationCheckFailureReason.INSTALLER_UNAVAILABLE;
        return new IntegrationClientStatusVO(client, ProgramState.UNKNOWN, null, compatibility,
            new McpIntegrationStatusVO(IntegrationState.UNKNOWN, null, reason),
            new SkillIntegrationStatusVO(IntegrationState.UNKNOWN, null, EXPECTED_SKILLS, null, List.of(), reason));
    }
}
