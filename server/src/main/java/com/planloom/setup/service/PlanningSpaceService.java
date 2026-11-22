package com.planloom.setup.service;

import com.planloom.setup.model.dto.RelocationDTO;
import com.planloom.setup.model.vo.PlanningSpaceVO;

/**
 * 查看规划空间位置和状态，管理待重启的搬迁请求。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface PlanningSpaceService {
    /**
     * 读取当前规划空间的本地状态。
     *
     * @return 规划空间与搬迁状态
     */
    public PlanningSpaceVO planningSpace();

    /**
     * 在应用配置记录重启后执行的搬迁或新建。
     *
     * @param request 新位置、模式与确认
     * @return 更新后的规划空间状态
     */
    public PlanningSpaceVO scheduleRelocation(RelocationDTO request);

    /**
     * 取消尚未执行的搬迁请求。
     *
     * @return 更新后的规划空间状态
     */
    public PlanningSpaceVO cancelRelocation();
}
