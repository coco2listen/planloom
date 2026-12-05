package com.planloom.goal.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.service.GoalDeletionService;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.recordId;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalDeletionController {
    private final GoalDeletionService service;

    @DeleteMapping("/goals/{id}")
    public Result<Void> deleteGoal(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id) {

        service.delete(recordId(id));
        return Result.success(null);
    }

}
