package com.planloom.goal.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.model.dto.GoalRequestDTO.ChangeGoalRouteDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.CreateGoalDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.CreatePhaseDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.GoalListQueryDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.dto.GoalRequestDTO.GoalListQueryDTO.Sort;
import com.planloom.goal.model.dto.GoalRequestDTO.GoalListQueryDTO.StatusFilter;
import com.planloom.goal.model.dto.GoalRequestDTO.SwitchPhaseDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.UpdateGoalDTO;
import com.planloom.goal.model.dto.GoalRequestDTO.UpdatePhaseDTO;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.vo.GoalResponseVO.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalDetailVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalListVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalUpdateResultVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.GoalResponseVO.PhaseVO;
import com.planloom.goal.service.GoalService;
import com.planloom.goal.service.GoalService.LifecycleAction;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.ListQueryParameters.date;
import static com.planloom.common.web.ListQueryParameters.enumList;
import static com.planloom.common.web.ListQueryParameters.enumValue;
import static com.planloom.common.web.ListQueryParameters.invalid;
import static com.planloom.common.web.ListQueryParameters.scalar;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalController {
    private static final String ID_PATTERN = "[0-9]{1,19}";
    private static final int MAX_QUERY_LENGTH = 200;
    private static final String TRUE_VALUE = "true";
    private static final String FALSE_VALUE = "false";

    private final GoalService goals;

    @PostMapping("/goals")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<GoalCreatedVO> createGoal(@Valid @RequestBody CreateGoalDTO input) {
        return Result.success(goals.create(input));
    }

    @GetMapping("/goals/{goalId}")
    public Result<GoalDetailVO> getGoalDetail(@PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(goals.detail(parseId(goalId, "goalId")));
    }

    @GetMapping("/goals")
    public Result<GoalListVO> listGoals(@RequestParam MultiValueMap<String, String> query) {
        String q = scalar(query, "q");
        if (q != null && q.length() > MAX_QUERY_LENGTH) {
            throw invalid("q");
        }
        List<StatusFilter> statuses = enumList(query, "status", StatusFilter.class);
        if (statuses.contains(StatusFilter.ALL) && statuses.size() != 1) {
            throw invalid("status");
        }
        Deadline deadline = enumValue(query, "deadline", Deadline.class, null);
        LocalDate from = date(query, "deadlineFrom");
        LocalDate to = date(query, "deadlineTo");
        boolean range = deadline == Deadline.RANGE;
        boolean validRange = from != null && to != null && !from.isAfter(to);
        if (range && !validRange) {
            throw invalid("deadline");
        }
        boolean hasDate = from != null || to != null;
        if (!range && hasDate) {
            throw invalid("deadline");
        }
        GoalListQueryDTO filters = new GoalListQueryDTO(q,
            GoalListQueryDTO.statuses(query.containsKey("status") ? statuses : null),
            Set.copyOf(enumList(query, "priority", Priority.class)), deadline, from, to,
            flag(query, "includeArchived"), flag(query, "includeDependencyBlockers"),
            enumValue(query, "sort", Sort.class, Sort.PRIORITY));
        return Result.success(goals.list(filters));
    }

    @PatchMapping("/goals/{goalId}")
    public Result<GoalUpdateResultVO> updateGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @Valid @RequestBody UpdateGoalDTO input) {
        return Result.success(goals.updateGoal(parseId(goalId, "goalId"), input));
    }

    @DeleteMapping("/goals/{id}")
    public Result<Void> deleteGoal(@PathVariable("id") @Pattern(regexp = ID_PATTERN) String id) {
        goals.deleteGoal(parseId(id, "id"));
        return Result.success(null);
    }

    @PostMapping("/goals/{goalId}/route-changes")
    public Result<GoalDetailVO> changeGoalRoute(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @Valid @RequestBody ChangeGoalRouteDTO input) {
        return Result.success(goals.changeRoute(parseId(goalId, "goalId"), input));
    }

    @PostMapping("/goals/{goalId}/phase-switches")
    public Result<GoalDetailVO> switchPhase(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @Valid @RequestBody SwitchPhaseDTO input) {
        return Result.success(goals.switchPhase(parseId(goalId, "goalId"), input));
    }

    @PostMapping("/goals/{goalId}/phases")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<PhaseVO> createPhase(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @Valid @RequestBody CreatePhaseDTO input) {
        return Result.success(goals.createPhase(parseId(goalId, "goalId"), input));
    }

    @PatchMapping("/phases/{phaseId}")
    public Result<PhaseVO> updatePhase(
        @PathVariable @Pattern(regexp = ID_PATTERN) String phaseId,
        @Valid @RequestBody UpdatePhaseDTO input) {
        return Result.success(goals.updatePhase(parseId(phaseId, "phaseId"), input));
    }

    @DeleteMapping("/phases/{phaseId}")
    public Result<Void> deletePhase(@PathVariable @Pattern(regexp = ID_PATTERN) String phaseId) {
        goals.deletePhase(parseId(phaseId, "phaseId"));
        return Result.success(null);
    }

    @PostMapping("/goals/{goalId}/pause")
    public Result<GoalWriteOutcomeVO> pauseGoal(@PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(goals.lifecycle(parseId(goalId, "goalId"), LifecycleAction.PAUSE));
    }

    @PostMapping("/goals/{goalId}/resume")
    public Result<GoalWriteOutcomeVO> resumeGoal(@PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(goals.lifecycle(parseId(goalId, "goalId"), LifecycleAction.RESUME));
    }

    @PostMapping("/goals/{goalId}/cancel")
    public Result<GoalWriteOutcomeVO> cancelGoal(@PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(goals.lifecycle(parseId(goalId, "goalId"), LifecycleAction.CANCEL));
    }

    @PostMapping("/goals/{goalId}/archive")
    public Result<GoalHeaderVO> archiveGoal(@PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(goals.archive(parseId(goalId, "goalId"), true));
    }

    @PostMapping("/goals/{goalId}/unarchive")
    public Result<GoalHeaderVO> unarchiveGoal(@PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(goals.archive(parseId(goalId, "goalId"), false));
    }

    private static long parseId(String value, String field) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw invalid(field);
        }
    }

    private static boolean flag(MultiValueMap<String, String> query, String key) {
        String value = scalar(query, key);
        if (value != null && !TRUE_VALUE.equals(value) && !FALSE_VALUE.equals(value)) {
            throw invalid(key);
        }
        return TRUE_VALUE.equals(value);
    }
}
