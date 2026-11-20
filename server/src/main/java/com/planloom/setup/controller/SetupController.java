package com.planloom.setup.controller;

import com.planloom.common.result.Result;
import com.planloom.setup.model.dto.SetupLocationDTO;
import com.planloom.setup.model.dto.StartSetupDTO;
import com.planloom.setup.model.dto.UseExistingPlanningSpaceDTO;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.model.vo.SetupLocationCheckVO;
import com.planloom.setup.model.vo.SetupStateVO;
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
        return Result.success(setup.check(request.location()));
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
        return Result.success(setup.resume(request.location()));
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
