package com.planloom.settings.service;

import com.planloom.settings.model.dto.PreviewBusinessDayChangeDTO;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.vo.BusinessDayChangePreviewVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;

/**
 * 初始化、读取和变更业务日界与业务时区，提供保存前的影响预览。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface BusinessDaySettingsService {
    /**
     * 在已有写事务中保存初始时区与日界，从包含初始化时刻的业务日开始生效。
     *
     * @param zone 初始业务时区
     * @param boundary 初始日界时刻
     * @param operationId 初始化操作记录的标识
     * @param now 初始化发生的实际时刻
     */
    public void initializeDefaults(ZoneId zone, LocalTime boundary, long operationId, Instant now);

    /**
     * 读取日界配置历史、当前和下一业务日区间以及当前渠道的操作权限。
     *
     * @param mcp 调用渠道是否为 MCP
     * @return 当前、待生效和历史配置组成的设置视图
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public BusinessDaySettingsVO read(boolean mcp);

    /**
     * 计算日界变更的生效候选日期、过渡日区间、作息例外影响与阻断原因。
     *
     * @param request 拟定的日界与业务时区
     * @return 变更预览及保存时用于复核的依据
     * @throws com.planloom.common.exception.BusinessException 日界或时区输入无效，或缺少现行配置
     */
    public BusinessDayChangePreviewVO preview(PreviewBusinessDayChangeDTO request);

    /**
     * 在写事务中重新校验预览，安排新配置生效并保存幂等记录。
     *
     * @param key 客户端提交的幂等键
     * @param request 拟定设置及确认时使用的预览依据
     * @return 写入或幂等重放后读回的业务日期设置
     * @throws com.planloom.common.exception.BusinessException 幂等键冲突、已有待生效变更、预览过期或变更无法应用
     */
    public BusinessDaySettingsVO update(String key, UpdateBusinessDaySettingsDTO request);
}
