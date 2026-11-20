package com.planloom.setup.controller;

import com.planloom.common.result.Result;
import com.planloom.generated.model.PlanningSpaceVO;
import com.planloom.generated.model.SetupLocationCheckVO;
import com.planloom.generated.model.SetupLocationDTO;
import com.planloom.generated.model.SetupStateVO;
import com.planloom.generated.model.StartSetupDTO;
import com.planloom.generated.model.UseExistingPlanningSpaceDTO;
import com.planloom.setup.service.SetupService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequiredArgsConstructor
public class SetupController {
    private final SetupService setup;

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/setup",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<SetupStateVO> getSetupState() {
        return Result.success(setup.state());
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/setup/location-check",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<SetupLocationCheckVO> checkSetupLocation(
            @Valid @RequestBody SetupLocationDTO request) {
        return Result.success(setup.check(request.getLocation()));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/setup",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<SetupStateVO> startSetup(
            @Valid @RequestBody StartSetupDTO request) {
        return Result.success(setup.start(request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/setup/resume",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<SetupStateVO> resumeSetup(
            @Valid @RequestBody SetupLocationDTO request) {
        return Result.success(setup.resume(request.getLocation()));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/setup/existing",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<SetupStateVO> useExistingPlanningSpace(
            @Valid @RequestBody UseExistingPlanningSpaceDTO request) {
        return Result.success(setup.useExisting(request));
    }

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/planning-space",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<PlanningSpaceVO> getPlanningSpace() {
        return Result.success(setup.planningSpace());
    }
}
