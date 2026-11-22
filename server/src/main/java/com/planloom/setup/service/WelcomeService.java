package com.planloom.setup.service;

import com.planloom.setup.model.vo.WelcomeProgressVO;

/**
 * 读取及完成当前规划空间的首次引导。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface WelcomeService {
    /**
     * 读取引导进度。
     *
     * @return 已保存的 AI 集成跳过标记及完成时间
     */
    public WelcomeProgressVO read();

    /**
     * 保存首次引导的完成记录，已完成时返回原记录。
     *
     * @param aiSkipped 是否跳过 AI 集成
     * @return 已保存的 AI 集成跳过标记及完成时间
     * @throws com.planloom.common.exception.BusinessException 首次完成时尚未保存作息基础模板
     */
    public WelcomeProgressVO complete(boolean aiSkipped);
}
