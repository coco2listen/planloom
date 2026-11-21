package com.planloom.repetition.service;

import com.planloom.repetition.model.dto.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import java.time.Instant;

/**
 * 初始化和读取规划空间的默认复习间隔。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface RepetitionSettingService {
    /**
     * 在已有写事务中建立数据库默认的复习间隔设置。
     *
     * @param now 配置写入时刻
     */
    public void initializeDefaults(Instant now);

    /**
     * 读取已初始化规划空间的当前默认复习间隔。
     *
     * @return 五轮复习间隔及设置版本
     */
    public RepetitionSettingsVO defaults();

    /**
     * 保存复习默认间隔及对应操作与修订。
     *
     * @param key 幂等键
     * @param request 编辑版本及提交字段
     * @return 当前默认间隔及版本
     * @throws com.planloom.common.exception.BusinessException 版本或幂等键冲突，或缺少有效修改
     */
    public RepetitionSettingsVO updateSettings(String key, UpdateRepetitionSettingsDTO request);
}
