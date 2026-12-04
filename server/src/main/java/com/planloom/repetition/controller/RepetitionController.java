package com.planloom.repetition.controller;

import com.planloom.common.result.Result;
import com.planloom.repetition.model.dto.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.repetition.service.RepetitionSettingService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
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
     * @param request 编辑版本与提交的默认间隔
     * @return 保存后的默认间隔及版本
     * @throws com.planloom.common.exception.BusinessException 编辑版本或提交字段不符合请求条件
     */
    @Operation(summary = "修改复习默认间隔", description = "Web only; applies to sequences started later.")
    @PatchMapping("/repetition/settings")
    public Result<RepetitionSettingsVO> updateRepetitionSettings(
        @Valid @RequestBody UpdateRepetitionSettingsDTO request) {

        return Result.success(repetition.updateSettings(request));
    }

}
