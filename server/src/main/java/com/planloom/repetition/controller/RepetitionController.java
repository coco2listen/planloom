package com.planloom.repetition.controller;

import com.planloom.common.result.Result;
import com.planloom.repetition.model.dto.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.repetition.service.RepetitionSettingService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供 Web 复习设置入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class RepetitionController {
    private final RepetitionSettingService repetition;

    /**
     * 局部修改今后开启的复习序列采用的默认间隔。
     *
     * @param key 幂等键
     * @param request 编辑版本与提交的默认间隔
     * @return 保存后的默认间隔及版本
     * @throws com.planloom.common.exception.BusinessException 编辑版本、提交字段或幂等键不符合请求条件
     */
    @Operation(summary = "修改复习默认间隔", description = "Web only; applies to sequences started later.")
    @PatchMapping("/repetition/settings")
    public Result<RepetitionSettingsVO> updateRepetitionSettings(
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateRepetitionSettingsDTO request) {

        return Result.success(repetition.updateSettings(key, request));
    }

    /**
     * 核实指定复习默认间隔请求是否已提交。
     *
     * @param key 原请求幂等键
     * @param request 原写入载荷
     * @return 已提交请求对应的当前默认间隔或空数据
     * @throws com.planloom.common.exception.BusinessException 原键与载荷不符
     */
    @Operation(
        summary = "核实复习默认间隔结果",
        description = "Web only. Matches the original key and request body in the current planning space. "
            + "Returns the current intervals if the request committed, or null. Does not write intervals.")
    @PostMapping("/repetition/settings/result")
    public Result<RepetitionSettingsVO> readRepetitionSettingsResult(
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdateRepetitionSettingsDTO request) {

        return Result.success(repetition.readSettingsResult(key, request));
    }
}
