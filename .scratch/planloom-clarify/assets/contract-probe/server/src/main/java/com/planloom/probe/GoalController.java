package com.planloom.probe;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.generated.api.GoalApi;
import com.planloom.generated.model.*;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class GoalController implements GoalApi {
    private final GoalVO goal = new GoalVO("1", "Java 后端", "初始说明", 1L);

    @Override
    public ResponseEntity<Result<GoalDetailVO>> getGoalDetail(String goalId) {
        if (goalId.equals("404")) throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "目标不存在");
        GoalDetailVO vo = new GoalDetailVO(Map.of(), List.of(), List.of(), List.of(), Map.of(), List.of());
        return ResponseEntity.ok(Result.ok(vo));
    }

    @Override
    public ResponseEntity<Result<GoalListVO>> listGoals() {
        return ResponseEntity.ok(Result.ok(new GoalListVO(List.of(goal), 1)));
    }

    @Override
    public ResponseEntity<Result<GoalVO>> updateGoal(String goalId, String idempotencyKey, UpdateGoalDTO dto) {
        if (goalId.equals("409")) {
            VersionConflict vc = new VersionConflict(7L, OperationChannel.MCP, null, List.of(
                    new VersionConflictField("name", "旧名", "新名"),
                    new VersionConflictField("description", null, Map.of("nested", List.of(1, true))),
                    new VersionConflictField("estimate", 30, 45.5)));
            BusinessException e = new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "字段已被修改");
            throw new VersionConflictException(e, vc);
        }
        if (dto.getName() != null) goal.setName(dto.getName());
        if (dto.getDescription().isPresent()) goal.description(dto.getDescription().get());
        goal.setVersion(goal.getVersion() + 1);
        return ResponseEntity.ok(Result.ok(goal));
    }

    @Override
    public ResponseEntity<Result<WriteOutcomeVO>> pauseGoal(String goalId, String idempotencyKey, PauseGoalDTO dto) {
        if (goalId.equals("202")) {
            WriteOutcomeVO vo = new WriteOutcomeVO(WriteOutcome.PENDING_CHANGE);
            vo.setPendingChange(new PendingChangeVO("900", "/goals/202"));
            return ResponseEntity.status(HttpStatus.ACCEPTED).body(Result.pending(vo));
        }
        WriteOutcomeVO vo = new WriteOutcomeVO(WriteOutcome.APPLIED);
        vo.setGoal(goal);
        return ResponseEntity.ok(Result.ok(vo));
    }

    @Override
    public ResponseEntity<Result<Void>> archiveGoal(String goalId, String idempotencyKey) {
        return ResponseEntity.ok(Result.ok(null));
    }

    @Override
    public ResponseEntity<Result<NullableProbeVO>> getNullableProbe() {
        NullableProbeVO vo = new NullableProbeVO(null, null, null, null, null, null);
        var req = ((org.springframework.web.context.request.ServletRequestAttributes)
                org.springframework.web.context.request.RequestContextHolder.currentRequestAttributes()).getRequest();
        if (req.getParameter("bad") != null) {
            // 反向对照：非 null 但缺少必填 name 的引用对象，校验器应报错
            vo = new NullableProbeVO("t", 1L, new GoalRefVO().id("1"), new NullableGoalRefVO().id("1"), new GoalRefVO().id("1"), java.util.List.of(1, "a"));
        }
        return ResponseEntity.ok(Result.ok(vo));
    }
}
