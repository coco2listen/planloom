package com.planloom.dayreview.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import com.planloom.dayreview.model.dto.UpdateDayNoteDTO;
import com.planloom.dayreview.model.enums.DayNoteKind;
import com.planloom.dayreview.model.vo.DayNoteVO;
import com.planloom.dayreview.model.vo.DayNotesVO;
import com.planloom.dayreview.service.DayNoteService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.ListQueryParameters.date;
import static com.planloom.common.web.ListQueryParameters.enumValue;
import static com.planloom.common.web.ListQueryParameters.scalar;

/**
 * Web 和 MCP 共用的业务日备注入口。
 *
 * @author silas
 * @since 2026-12-03
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class DayNoteController {
    private final DayNoteService notes;

    /**
     * 读取指定业务日期的全部备注。
     *
     * @param day 业务日期
     * @return 该日期的备注
     */
    @McpTool("get_day_notes")
    @Operation(summary = "读取业务日期备注",
        description = "Read all current notes for this business date, including an unpublished date.")
    @GetMapping("/days/{businessDate}/notes")
    public Result<DayNotesVO> read(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day) {

        return Result.success(notes.read(day));
    }

    /**
     * 保存或清空指定业务日期的一种备注。
     *
     * @param day 业务日期
     * @param change 备注种类和正文
     * @param request 用于判定调用渠道的请求
     * @return 该备注的保存结果
     * @throws BusinessException 未来业务日期填写事实或经验
     */
    @McpTool("update_day_note")
    @Operation(summary = "保存业务日期备注",
        description = "Replace one authorized note by kind. An empty or whitespace-only content clears it. Only DATE_REQUIREMENT may have new content on a future date.")
    @PutMapping("/days/{businessDate}/notes")
    public Result<DayNoteVO> update(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day,
        @Valid @RequestBody UpdateDayNoteDTO change,
        HttpServletRequest request) {

        return Result.success(notes.update(day, change, SecurityConfig.isMcp(request)));
    }

    /**
     * 按可组合的日期条件、种类和字面正文查找跨日备注。
     *
     * @param query 筛选条件
     * @return 匹配的备注
     * @throws BusinessException 日期范围或正文条件无效
     */
    @McpTool("search_day_notes")
    @Operation(summary = "查询跨日备注",
        description = "Read matching notes in descending business-date order. Supply q or a business-date bound. The search has no implicit recent date window.")
    @GetMapping("/day-notes")
    public Result<DayNotesVO> search(@RequestParam MultiValueMap<String, String> query) {

        return Result.success(notes.search(date(query, "dateFrom"), date(query, "dateTo"),
            enumValue(query, "kind", DayNoteKind.class, null), scalar(query, "q")));
    }
}
