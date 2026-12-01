package com.planloom.settings.service;

import com.planloom.settings.model.vo.BusinessDayVO;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 计算、读取和固化业务日期区间，并将业务本地时刻解析为实际时刻。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface BusinessDayService {
    /**
     * 某个业务日期的实际区间、适用配置和正式计划发布状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Day(LocalDate date, Instant start, Instant end, ZoneId zone, String boundary,
        long settingId, boolean published) {
    }

    /**
     * 读取注入的业务时钟，确定当前业务日期。
     *
     * @return 当前时刻所属的业务日期
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public LocalDate today();

    /**
     * 按实际时间区间确定某一时刻的业务日期，优先使用已固化的区间。
     *
     * @param now 待定位的实际时刻
     * @return 包含该时刻的业务日期
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public LocalDate currentDate(Instant now);

    /**
     * 读取已固化业务日，或依据配置历史计算其实际区间。
     *
     * @param date 要查询的业务日期
     * @return 业务日的实际区间与配置
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public Day day(LocalDate date);

    /**
     * 批量读取业务日期对应的已固化或计算区间。
     *
     * @param dates 要查询的业务日期集合
     * @return 以业务日期为键的区间，空集合返回空映射
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public Map<LocalDate, Day> days(Set<LocalDate> dates);

    /**
     * 按业务日期升序读取连续日期区间。
     *
     * @param from 范围起始业务日期，含该日
     * @param to 范围终止业务日期，含该日
     * @return 该范围内按日期升序排列的业务日
     * @throws IllegalArgumentException 起始日迟于终止日的下一日
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public List<Day> days(LocalDate from, LocalDate to);

    /**
     * 固化引用的业务日，必要时补齐至现有固化区间的中间日期。
     *
     * @param date 需要固化的业务日期
     * @return 固化后可用于业务引用的日期区间
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public Day fix(LocalDate date);

    /**
     * 为已固化且尚未发布的业务日写入首次发布时刻。
     *
     * @param date 已固化的业务日期
     * @param now 正式计划发布时间
     * @throws com.planloom.common.exception.BusinessException 该日已标记为已发布，或没有可更新的已固化记录
     */
    public void markPublished(LocalDate date, Instant now);

    /**
     * 读取业务日的响应视图，包括相对当前时刻的状态与页面可用操作。
     *
     * @param date 要查询的业务日期
     * @return 业务日视图
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public BusinessDayVO businessDay(LocalDate date);

    /**
     * 使用调用方已取得的时刻读取业务日视图。
     *
     * @param date 要查询的业务日期
     * @param now 本次业务读取使用的时刻
     * @return 业务日视图
     */
    public BusinessDayVO businessDay(LocalDate date, Instant now);

    /**
     * 为已有有效作息的调用方构造业务日视图。
     *
     * @param date 业务日期
     * @param now 判定日期关系的时刻
     * @param scheduleConfigured 此日期有效作息的配置状态
     * @return 对应日期的业务日视图
     */
    public BusinessDayVO businessDay(LocalDate date, Instant now, boolean scheduleConfigured);

    /**
     * 固化业务日期并返回可供 API 使用的业务日视图。
     *
     * @param date 需要固化的业务日期
     * @return 固化后的业务日视图
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public BusinessDayVO freeze(LocalDate date);

    /**
     * 将业务本地时间解析为实际时刻，夏令时重叠且未指定偏移时采用较早偏移。
     *
     * @param local ISO 格式的本地日期时间
     * @param offsetMinutes UTC 偏移分钟数，空值采用时区的默认合法偏移
     * @param zone 业务时区
     * @return 解析出的实际时刻
     * @throws com.planloom.common.exception.BusinessException 本地时间无效、落在夏令时缺口内，或偏移不适用于时区
     */
    public Instant resolve(String local, Integer offsetMinutes, ZoneId zone);
}
