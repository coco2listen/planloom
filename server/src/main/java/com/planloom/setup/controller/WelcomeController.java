package com.planloom.setup.controller;

import com.planloom.common.result.Result;
import com.planloom.setup.model.dto.CompleteWelcomeStepDTO;
import com.planloom.setup.model.vo.WelcomeProgressVO;
import com.planloom.setup.service.WelcomeService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供 Web 首次引导进度、推进与重新查看。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class WelcomeController {
    private final WelcomeService welcome;

    /**
     * 读取首次引导进度。
     *
     * @return 当前进度
     */
    @Operation(summary = "读取首次引导")
    @GetMapping("/welcome")
    public Result<WelcomeProgressVO> getWelcomeProgress() {

        return Result.success(welcome.read());
    }

    /**
     * 完成首次引导的一步。
     *
     * @param body 刚完成的步骤
     * @return 写入后的进度
     */
    @Operation(summary = "完成首次引导步骤")
    @PutMapping("/welcome/step")
    public Result<WelcomeProgressVO> completeWelcomeStep(@Valid @RequestBody CompleteWelcomeStepDTO body) {

        return Result.success(welcome.complete(body));
    }

    /**
     * 重新打开已完成的首次引导。
     *
     * @return 已保存的进度及完成标记
     */
    @Operation(summary = "重新查看首次引导")
    @PostMapping("/welcome/replay")
    public Result<WelcomeProgressVO> replayWelcome() {

        return Result.success(welcome.read());
    }
}
