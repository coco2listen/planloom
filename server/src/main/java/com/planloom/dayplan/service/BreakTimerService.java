package com.planloom.dayplan.service;

import com.planloom.common.exception.BusinessException;

/**
 * 播放休息计时结束的本机提示音。
 *
 * @author silas
 * @since 2026-12-02
 */
public interface BreakTimerService {

    /**
     * 立即播放一声，近期同一请求的重放只返回原结果。
     *
     * @param key 浏览器为本轮休息生成的幂等键
     * @throws BusinessException 无法完成播放
     */
    public void playChime(String key);
}
