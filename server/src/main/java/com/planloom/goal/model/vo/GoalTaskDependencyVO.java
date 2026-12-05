package com.planloom.goal.model.vo;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.task.model.vo.TaskUnmetPredecessorVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record GoalTaskDependencyVO(@NotNull @Valid PreviewRefVO task,
    @NotNull @Size(min = 1) List<@NotNull @Valid TaskUnmetPredecessorVO> unmetPredecessors) {
}
