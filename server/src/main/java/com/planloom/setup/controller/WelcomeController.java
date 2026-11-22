package com.planloom.setup.controller;

import com.planloom.common.result.Result;
import com.planloom.setup.model.dto.CompleteWelcomeDTO;
import com.planloom.setup.model.vo.WelcomeProgressVO;
import com.planloom.setup.service.WelcomeService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供 Web 首次引导的进度读取与完成入口。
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
    @Operation(summary = "读取首次引导", description = "读取当前规划空间的首次引导进度。`completedAt` 为 null 时表示引导尚未完成。")
    @GetMapping("/welcome")
    public Result<WelcomeProgressVO> getWelcomeProgress() {

        return Result.success(welcome.read());
    }

    /**
     * 完成首次引导。
     *
     * @param body 是否跳过 AI 集成
     * @return 已保存的进度
     * @throws com.planloom.common.exception.BusinessException 首次完成时尚未保存作息基础模板
     */
    @Operation(summary = "完成首次引导", description = """
        首次完成时，在同一写事务内检查作息基础模板是否已保存，并记录请求中的 `aiSkipped` 与服务端完成时刻。
        没有基础模板时返回 422 `WELCOME_STEP_INVALID`，进度保持原样。已完成时直接返回现有进度，即使请求中的
        `aiSkipped` 不同或已经没有基础模板，也不改写已保存的两个字段。AI 集成状态不阻塞完成。
        """)
    @PostMapping("/welcome/complete")
    public Result<WelcomeProgressVO> completeWelcome(
        @Valid @RequestBody CompleteWelcomeDTO body) {

        return Result.success(welcome.complete(body.aiSkipped()));
    }
}
