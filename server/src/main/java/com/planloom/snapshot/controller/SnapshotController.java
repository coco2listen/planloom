package com.planloom.snapshot.controller;

import com.planloom.common.result.Result;
import com.planloom.snapshot.model.dto.UpdateSnapshotSettingsDTO;
import com.planloom.snapshot.model.vo.SnapshotStatusVO;
import com.planloom.snapshot.service.SnapshotService;
import com.planloom.snapshot.service.SnapshotSettingsService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供只在 Web 渠道使用的快照状态、设置与手动生成接口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class SnapshotController {
    private final SnapshotService snapshots;
    private final SnapshotSettingsService settings;

    /**
     * 读取管理中快照的位置、状态和最近结果。
     *
     * @return 完整快照状态
     */
    @Operation(summary = "读取 HTML 快照状态")
    @GetMapping("/snapshot")
    public Result<SnapshotStatusVO> getSnapshotStatus() {
        return Result.success(snapshots.status());
    }

    /**
     * 将当前窗口内的正式日计划和执行事实写入独立 HTML。
     *
     * @return 发布后读取的快照状态
     */
    @Operation(summary = "生成 HTML 快照")
    @PostMapping("/snapshot/generate")
    public Result<SnapshotStatusVO> generateSnapshot() {
        return Result.success(snapshots.generate());
    }

    /**
     * 保存快照设置，关闭备注与反馈时在提交后刷新，再读回实际文件状态。
     *
     * @param key 幂等键
     * @param request 编辑版本与备注反馈开关
     * @return 更新后的快照状态
     * @throws com.planloom.common.exception.BusinessException 编辑版本或幂等键不符合请求条件
     */
    @Operation(summary = "修改 HTML 快照设置", description = "Web only. Turning includeNotes off saves the setting"
        + " and marks the snapshot stale (NOTES_EXCLUDED) in one write transaction, then after commit refreshes"
        + " the snapshot and removes the old file when needed (07 Q11.9); a refresh failure does not roll back"
        + " the setting and is reported through the returned status. Turning it on saves only; the next trigger"
        + " regenerates (07 Q11).")
    @PatchMapping("/snapshot/settings")
    public Result<SnapshotStatusVO> updateSnapshotSettings(
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateSnapshotSettingsDTO request) {

        if (settings.updateSettings(key, request)) {
            snapshots.refreshAfterCommit();
        }
        return Result.success(snapshots.status());
    }
}
