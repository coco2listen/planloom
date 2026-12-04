package com.planloom.dayreview.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.dayreview.model.dto.UpdateDayNoteDTO;
import com.planloom.dayreview.model.enums.DayNoteKind;
import com.planloom.dayreview.model.vo.DayNoteVO;
import com.planloom.dayreview.model.vo.DayNotesVO;
import java.time.LocalDate;

/**
 * 读取和维护业务日期的事实、指定日期需求和参考经验。
 *
 * @author silas
 * @since 2026-12-03
 */
public interface DayNoteService {

    /**
     * 读取指定业务日期的备注，允许没有正式计划的日期。
     *
     * @param date 业务日期
     * @return 该日期的备注
     */
    public DayNotesVO read(LocalDate date);

    /**
     * 查找明确日期或文本范围内的备注。
     *
     * @param from 含起始日期
     * @param to 含结束日期
     * @param kind 可选备注种类
     * @param query 可选字面正文
     * @return 符合条件的备注
     * @throws BusinessException 筛选条件缺少或不合法
     */
    public DayNotesVO search(LocalDate from, LocalDate to, DayNoteKind kind, String query);

    /**
     * 保存或清空一类日期备注。
     *
     * @param date 业务日期
     * @param change 备注种类及正文
     * @param mcp 是否由 MCP 调用
     * @return 当前有效正文及更新时间
     * @throws BusinessException 未来日期填写事实或经验
     */
    public DayNoteVO update(LocalDate date, UpdateDayNoteDTO change, boolean mcp);
}
