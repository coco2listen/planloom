package com.planloom.stats.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.stats.model.dto.StatsQueryDTO;
import com.planloom.stats.model.enums.StatsEnums.StatsDimension;
import com.planloom.stats.model.enums.StatsEnums.StatsPeriod;
import com.planloom.stats.model.vo.StatsVO;
import com.planloom.stats.model.enums.StatsEnums.StatsFilterKind;
import com.planloom.stats.service.StatsService;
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

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class StatsController {
    private static final Pattern BUSINESS_DATE = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
    private static final Pattern FILTER = Pattern.compile("ALL|UNASSIGNED|[0-9]{1,19}");

    private final StatsService stats;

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
