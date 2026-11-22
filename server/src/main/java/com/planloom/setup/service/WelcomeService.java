package com.planloom.setup.service;

import com.planloom.setup.model.dto.CompleteWelcomeStepDTO;
import com.planloom.setup.model.vo.WelcomeProgressVO;

/**
 * 读取及推进当前规划空间的首次引导。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface WelcomeService {
    /**
     * 读取引导进度。
     *
     * @return 已保存的步骤及完成时间
     */
    public WelcomeProgressVO read();

    /**
     * 依次推进引导，已完成步骤可安全重试。
     *
     * @param body 刚完成的步骤及跳过选择
     * @return 已保存的步骤及完成时间
     */
    public WelcomeProgressVO complete(CompleteWelcomeStepDTO body);
}
