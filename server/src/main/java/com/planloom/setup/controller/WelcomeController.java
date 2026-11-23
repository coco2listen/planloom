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
     * @param body 兼容旧客户端的请求
     * @return 已保存的进度
     * @throws com.planloom.common.exception.BusinessException 首次完成条件未满足
     */
    @Operation(summary = "完成首次引导", description = """
        首次完成需要已保存的业务日期配置和作息基础模板、可用的规划空间数据库，以及已在记录的项目目录中安装 MCP
        和 Skill 的同一个客户端。实时安装检查在写事务外完成，写事务复核数据库条件并保存服务端完成时刻。
        尚未达到完成条件时拒绝写入。请求中的 `aiSkipped` 是兼容字段，新记录固定保存为 false。
        已完成时直接返回原有进度，包括旧版保存的跳过标记和完成时刻。
        """)
    @PostMapping("/welcome/complete")
    public Result<WelcomeProgressVO> completeWelcome(
        @Valid @RequestBody CompleteWelcomeDTO body) {

        return Result.success(welcome.complete());
    }
}
