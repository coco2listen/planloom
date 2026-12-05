package com.planloom.settings.service;

import com.planloom.settings.model.vo.AppShellVO;
import com.planloom.settings.model.vo.HealthVO;
import com.planloom.settings.model.vo.TimeZoneListVO;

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

}
