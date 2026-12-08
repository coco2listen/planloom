package com.planloom.task.model.vo;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.PredecessorVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record DependencyLockVO(@NotNull List<@Valid PredecessorVO> tasks, @NotNull List<@Valid PreviewRefVO> phases) {

    public static final DependencyLockVO NONE = new DependencyLockVO(List.of(), List.of());

    public boolean locked() {
        return !tasks.isEmpty() || !phases.isEmpty();
    }
}
