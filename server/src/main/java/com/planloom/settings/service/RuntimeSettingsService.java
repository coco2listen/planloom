package com.planloom.settings.service;

import com.planloom.settings.model.dto.UpdateLaunchModeDTO;
import com.planloom.settings.model.vo.AppShellVO;
import com.planloom.settings.model.vo.RuntimeStatusVO;
import com.planloom.settings.model.vo.HealthVO;
import com.planloom.settings.model.vo.TimeZoneListVO;
import java.util.UUID;

/**
 * 提供本地服务健康、Web 顶栏状态及业务时区候选。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface RuntimeSettingsService {
    /**
     * 读取当前服务进程和数据源的健康状态。
     *
     * @return 服务标识、进程标识、初始化状态和健康状态
     */
    public HealthVO health();

    /**
     * 读取 Web 页面的公共顶栏状态。
     *
     * @param includeRunningTimer 是否包含全局计时修订标识
     * @return 初始化状态、可用时的当前业务日期及顶栏计数
     */
    public AppShellVO appShell(boolean includeRunningTimer);

    /**
     * 以当前业务时刻查询可选时区偏移，并为各时区生成中文显示名。
     *
     * @return 按时区标识排序的候选列表及总数
     */
    public TimeZoneListVO timeZones();

    /**
     * 读取当前进程与 macOS 的启动配置。
     *
     * @return 本地服务运行配置
     */
    public RuntimeStatusVO status();

    /**
     * 切换后读取实际配置。
     *
     * @param body 目标方式与预期方式
     * @return 重读后的本地服务运行配置
     */
    public RuntimeStatusVO updateLaunchMode(UpdateLaunchModeDTO body);

    /**
     * 准备重启当前进程。
     *
     * @param relocationId 关联的原搬迁标识，可空
     * @return 可在发送成功响应后执行的重启动作
     * @throws com.planloom.common.exception.BusinessException 无法确认进程归属或准备重启
     */
    public Runnable prepareRestart(UUID relocationId);
}
