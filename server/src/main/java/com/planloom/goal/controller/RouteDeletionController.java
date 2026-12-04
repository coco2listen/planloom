package com.planloom.goal.controller;

import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.goal.model.vo.PhaseDeletionPreviewVO;
import com.planloom.goal.model.vo.MilestoneDeletionPreviewVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.RouteDeletionService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 阶段与里程碑永久删除的 Web 入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class RouteDeletionController {
    private static final String ID_PATTERN = "[0-9]{1,19}";
    private final RouteDeletionService deletion;

    /**
     * @param phaseId 阶段标识
     * @return 阶段永久删除影响
     */
    @Operation(summary = "预览永久删除阶段",
        description = "Web-only preview including removed precedences and their effect on successors.")
    @PostMapping("/phases/{phaseId}/deletion-preview")
    public Result<PhaseDeletionPreviewVO> previewPhaseDeletion(
        @PathVariable @Pattern(regexp = ID_PATTERN) String phaseId) {

        return Result.success(deletion.previewPhase(GoalChangeSupport.id(phaseId)));
    }

    /**
     * @param milestoneId 里程碑标识
     * @return 里程碑永久删除影响
     */
    @Operation(summary = "预览永久删除里程碑", description = "Web-only preview.")
    @PostMapping("/milestones/{milestoneId}/deletion-preview")
    public Result<MilestoneDeletionPreviewVO> previewMilestoneDeletion(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId) {

        return Result.success(deletion.previewMilestone(GoalChangeSupport.id(milestoneId)));
    }

    /**
     * @param phaseId 阶段标识
     * @param input 确认参数
     * @param key 幂等键
     * @return 已删除
     */
    @Operation(summary = "永久删除阶段及其关联数据",
        description = "Web only (05 Q14.3, schema.md 4.8). Writes a route revision of the goal.")
    @DeleteMapping("/phases/{phaseId}")
    public Result<Void> deletePhase(
        @PathVariable @Pattern(regexp = ID_PATTERN) String phaseId,
        @Valid @ModelAttribute PreviewedActionDTO input,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key) {

        deletion.deletePhase(GoalChangeSupport.id(phaseId), input, key);
        return Result.success(null);
    }

    /**
     * @param milestoneId 里程碑标识
     * @param input 确认参数
     * @param key 幂等键
     * @return 已删除
     */
    @Operation(summary = "永久删除里程碑及其关联数据", description = "Web only (05 Q14.3, schema.md 4.8).")
    @DeleteMapping("/milestones/{milestoneId}")
    public Result<Void> deleteMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @Valid @ModelAttribute PreviewedActionDTO input,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key) {

        deletion.deleteMilestone(GoalChangeSupport.id(milestoneId), input, key);
        return Result.success(null);
    }
}
