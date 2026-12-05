package com.planloom.goal.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.model.dto.CreateGoalDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.dto.GoalListQueryDTO.Sort;
import com.planloom.goal.model.dto.GoalListQueryDTO.StatusFilter;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.vo.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.model.vo.GoalListVO;
import com.planloom.goal.service.GoalService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.ListQueryParameters.scalar;
import static com.planloom.common.web.ListQueryParameters.date;
import static com.planloom.common.web.ListQueryParameters.enumValue;
import static com.planloom.common.web.ListQueryParameters.enumList;
import static com.planloom.common.web.ListQueryParameters.invalid;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalController {
    private static final int MAX_QUERY_LENGTH = 200;
    private static final String INCLUDE_ARCHIVED = "true";
    private static final String EXCLUDE_ARCHIVED = "false";
    private final GoalService goals;

    @PostMapping("/goals")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<GoalCreatedVO> createGoal(
        @Valid @RequestBody CreateGoalDTO input) {

        return Result.success(goals.create(input));
    }

    @GetMapping("/goals/{goalId}")
    public Result<GoalDetailVO> getGoalDetail(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId) {

        try {
            return Result.success(goals.detail(Long.parseLong(goalId)));
        } catch (NumberFormatException error) {
            throw invalid("goalId");
        }
    }

    @GetMapping("/goals")
    public Result<GoalListVO> listGoals(
        @RequestParam MultiValueMap<String, String> query) {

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
        GoalListQueryDTO filters =
            new GoalListQueryDTO(q, GoalListQueryDTO.statuses(query.containsKey("status") ? statuses : null),
                Set.copyOf(enumList(query, "priority", Priority.class)), deadline, from, to,
                flag(query, "includeArchived"), flag(query, "includeDependencyBlockers"),
                enumValue(query, "sort", Sort.class, Sort.PRIORITY));
        return Result.success(goals.list(filters));
    }

    private static boolean flag(MultiValueMap<String, String> query, String key) {
        String value = scalar(query, key);
        if (value != null && !INCLUDE_ARCHIVED.equals(value) && !EXCLUDE_ARCHIVED.equals(value)) {
            throw invalid(key);
        }
        return INCLUDE_ARCHIVED.equals(value);
    }

}
