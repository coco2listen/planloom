package com.planloom.repetition.controller;

import com.planloom.common.result.Result;
import com.planloom.repetition.model.dto.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.repetition.service.RepetitionSettingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class RepetitionController {
    private final RepetitionSettingService repetition;

    @PatchMapping("/repetition/settings")
    public Result<RepetitionSettingsVO> updateRepetitionSettings(
        @Valid @RequestBody UpdateRepetitionSettingsDTO request) {

        return Result.success(repetition.updateSettings(request));
    }

}
