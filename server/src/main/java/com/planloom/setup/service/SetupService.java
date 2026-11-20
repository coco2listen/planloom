package com.planloom.setup.service;

import com.planloom.setup.model.dto.StartSetupDTO;
import com.planloom.setup.model.dto.UseExistingPlanningSpaceDTO;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.model.vo.SetupLocationCheckVO;
import com.planloom.setup.model.vo.SetupStateVO;

/**
 * 协调规划空间的检查、创建、接续、接入和状态读取。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface SetupService {
    /**
     * 读取初始化任务状态和表单默认值。
     *
     * @return 状态、进度及可用的失败详情
     */
    public SetupStateVO state();

    /**
     * 规范化路径并只读检查其内容与数据结构兼容性。
     *
     * @param input 绝对路径或以 {@code ~/} 开头的路径
     * @return 位置分类、现有规划空间信息或不可访问原因
     * @throws com.planloom.common.exception.BusinessException 规划空间已启用或路径不合法
     */
    public SetupLocationCheckVO check(String input);

    /**
     * 重新检查位置并启动创建任务，相同参数的并发重试返回当前进度。
     *
     * @param request 规划空间位置、名称、业务时区与日界
     * @return 创建任务的当前状态
     * @throws com.planloom.common.exception.BusinessException 初始化已完成、参数无效、位置变化、另有任务运行或本地参数保存失败
     */
    public SetupStateVO start(StartSetupDTO request);

    /**
     * 复核选定位置，使用已保存的参数接续初始化或接入已完成的同版本空间。
     *
     * @param input 要接续的位置
     * @return 接续后的任务状态或已接入状态
     * @throws com.planloom.common.exception.BusinessException 位置不合法或不可接续、已有冲突任务、已完成初始化或接入失败
     */
    public SetupStateVO resume(String input);

    /**
     * 重新检查位置并接入已初始化且数据结构与应用相同的规划空间。
     *
     * @param request 要接入的位置及可选的版本确认信息
     * @return 接入后的初始化状态
     * @throws com.planloom.common.exception.BusinessException 位置变化、结构不兼容、另有初始化任务、规划空间已启用或无法接入
     */
    public SetupStateVO useExisting(UseExistingPlanningSpaceDTO request);

    /**
     * 读取当前启用的规划空间与本地运行路径。
     *
     * @return 规划空间名称、数据库及应用目录等信息
     * @throws com.planloom.common.exception.BusinessException 规划空间尚未启用
     */
    public PlanningSpaceVO planningSpace();
}
