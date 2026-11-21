package com.planloom.integration.service;

import com.planloom.integration.model.dto.InstallIntegrationsDTO;
import com.planloom.integration.model.vo.IntegrationInstallResultVO;
import com.planloom.integration.model.vo.IntegrationStatusVO;

/**
 * 读取 AI 集成状态并委托共用安装器执行所选操作。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface IntegrationService {

    /**
     * 实时检查各客户端的安装状态。
     *
     * @param directory 待校验目录，省略时使用已记录目录
     * @return 各客户端的实际状态或已知检查失败原因
     */
    public IntegrationStatusVO status(String directory);

    /**
     * 安装所选项目并检查安装后的实际状态。
     *
     * @param body 所选客户端和安装项
     * @return 逐项结果和安装后状态
     * @throws com.planloom.common.exception.BusinessException 请求重复、已有安装执行中或无法取得任何结果
     */
    public IntegrationInstallResultVO install(InstallIntegrationsDTO body);
}
