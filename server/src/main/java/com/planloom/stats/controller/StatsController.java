package com.planloom.stats.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.stats.model.dto.StatsQueryDTO;
import com.planloom.stats.model.dto.StatsQueryDTO.StatsDimension;
import com.planloom.stats.model.dto.StatsQueryDTO.StatsPeriod;
import com.planloom.stats.model.vo.StatsVO;
import com.planloom.stats.model.vo.StatsVO.StatsFilterKind;
import com.planloom.stats.service.StatsService;
import io.swagger.v3.oas.annotations.Operation;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 供 Web 和 MCP 读取相同统计事实的接口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class StatsController {
    /** 只接受业务日期的标准四位年格式。 */
    private static final Pattern BUSINESS_DATE = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
    /** 允许的统计范围参数。 */
    private static final Pattern FILTER = Pattern.compile("ALL|UNASSIGNED|[0-9]{1,19}");

    private final StatsService stats;

    /**
     * 读取指定范围的统计聚合。
     *
     * @param period 要查看的周期粒度
     * @param anchor 定位周期的业务日期
     * @param dimension 目标或活动类别维度
     * @param filter 全量、未归属或分类对象
     * @return 统计页面的数据
     * @throws BusinessException 参数不合法或引用的对象不存在
     */
    @McpTool("get_stats")
    @Operation(summary = "读取统计页面聚合数据", description = "Stats page aggregate shared by Web and MCP (ticket 51 Q1). "
        + "Computed in one read-only transaction with one server \"now\"; no write side effects, no cache or stored "
        + "statistics. The period containing anchor is used as a whole; the current period counts valid facts up to "
        + "the current business date only. filter narrows measures, buckets and trend; breakdown always covers the "
        + "whole dimension (Q2). Unfinished segments are never counted (Q8). Every parameter may be omitted: "
        + "period MONTH, anchor the current business date, dimension GOAL, filter ALL; dynamic defaults use the same "
        + "server now as the rest of the read. A present but invalid parameter is an error, never silently replaced "
        + "by its default (ticket 51 round 3).")
    @GetMapping("/stats")
    public Result<StatsVO> getStats(
        @RequestParam(required = false) String period,
        @RequestParam(required = false) String anchor,
        @RequestParam(required = false) String dimension,
        @RequestParam(required = false) String filter) {

        StatsPeriod selected = period == null ? StatsPeriod.MONTH : parameter(StatsPeriod.class, period, "period");
        StatsDimension group = dimension == null ? StatsDimension.GOAL
            : parameter(StatsDimension.class, dimension, "dimension");
        String scope = filter == null ? StatsFilterKind.ALL.name() : filter;
        boolean unassignedTag = group == StatsDimension.ACTIVITY_TAG && StatsFilterKind.UNASSIGNED.name().equals(scope);
        if (!FILTER.matcher(scope).matches() || unassignedTag) {
            throw invalid("filter");
        }
        return Result.success(stats.stats(new StatsQueryDTO(selected, date(anchor), group, scope)));
    }

    private static LocalDate date(String value) {
        if (value == null) {
            return null;
        }
        try {
            if (BUSINESS_DATE.matcher(value).matches()) {
                return LocalDate.parse(value);
            }
        } catch (DateTimeParseException invalid) {
            throw invalid("anchor");
        }
        throw invalid("anchor");
    }

    private static <T extends Enum<T>> T parameter(Class<T> type, String value, String name) {
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException invalid) {
            throw invalid(name);
        }
    }

    private static BusinessException invalid(String field) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "统计参数不合法",
            problem -> problem.setFieldErrors(List.of(new FieldError(field, "参数无效"))));
    }
}
