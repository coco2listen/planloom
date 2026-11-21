package com.planloom.snapshot.controller;

import com.planloom.common.result.Result;
import com.planloom.snapshot.model.vo.SnapshotStatusVO;
import com.planloom.snapshot.service.SnapshotService;
import io.swagger.v3.oas.annotations.Operation;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供只在 Web 渠道使用的快照状态与手动生成接口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api/snapshot")
@RequiredArgsConstructor
public class SnapshotController {
    private final SnapshotService snapshots;

    /**
     * 读取管理中快照的位置、状态和最近结果。
     *
     * @return 完整快照状态
     */
    @Operation(summary = "读取 HTML 快照状态")
    @GetMapping
    public Result<SnapshotStatusVO> getSnapshotStatus() {
        return Result.success(snapshots.status());
    }

    /**
     * 将当前窗口内的正式日计划和执行事实写入独立 HTML。
     *
     * @return 发布后读取的快照状态
     */
    @Operation(summary = "生成 HTML 快照")
    @PostMapping("/generate")
    public Result<SnapshotStatusVO> generateSnapshot() {
        return Result.success(snapshots.generate());
    }
}
