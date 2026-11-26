package com.planloom.setup.controller;

import com.planloom.common.result.Result;
import com.planloom.setup.model.dto.RelocationDTO;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.service.PlanningSpaceService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供独立于业务数据库的规划空间设置。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class PlanningSpaceController {
    private final PlanningSpaceService spaces;

    /**
     * 查询规划空间与重启操作。
     *
     * @return 规划空间状态
     */
    @Operation(summary = "读取规划空间")
    @GetMapping("/settings/planning-space")
    public Result<PlanningSpaceVO> getPlanningSpace() {

        return Result.success(spaces.planningSpace());
    }

    /**
     * 记录待重启的更换位置请求。
     *
     * @param request 搬迁模式、完整路径与确认
     * @return 更新后的规划空间状态
     */
    @Operation(summary = "安排规划空间搬迁",
        description = "Cancel any pending relocation before scheduling another. "
            + "Only an explicitly confirmed NEW request may remove the old directory recursively.")
    @PostMapping("/settings/planning-space/relocation")
    public Result<PlanningSpaceVO> schedulePlanningSpaceRelocation(@Valid @RequestBody RelocationDTO request) {

        return Result.success(spaces.scheduleRelocation(request));
    }

    /**
     * 撤回未执行的更换位置请求。
     *
     * @param relocationId 用户核对的原搬迁标识，可空
     * @return 更新后的规划空间状态
     */
    @Operation(summary = "取消规划空间搬迁",
        description = "Cancel the current pending relocation. "
            + "When a relocation identity is supplied, it must match the current pending relocation.")
    @DeleteMapping("/settings/planning-space/relocation")
    public Result<PlanningSpaceVO> cancelPlanningSpaceRelocation(
        @RequestHeader(value = "X-Planloom-Relocation-Id", required = false) UUID relocationId) {

        return Result.success(spaces.cancelRelocation(relocationId));
    }
}
