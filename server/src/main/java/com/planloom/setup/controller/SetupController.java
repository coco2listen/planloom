package com.planloom.setup.controller;

import com.planloom.common.result.Result;
import com.planloom.generated.api.SetupApi;
import com.planloom.generated.model.PlanningSpaceVO;
import com.planloom.generated.model.SetupLocationCheckVO;
import com.planloom.generated.model.SetupLocationDTO;
import com.planloom.generated.model.SetupStateVO;
import com.planloom.generated.model.StartSetupDTO;
import com.planloom.generated.model.UseExistingPlanningSpaceDTO;
import com.planloom.setup.service.SetupService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class SetupController implements SetupApi {
    private final SetupService setup;

    @Override
    public ResponseEntity<Result<SetupStateVO>> getSetupState() {
        return ResponseEntity.ok(Result.success(setup.state()));
    }

    @Override
    public ResponseEntity<Result<SetupLocationCheckVO>> checkSetupLocation(SetupLocationDTO request) {
        return ResponseEntity.ok(Result.success(setup.check(request.getLocation())));
    }

    @Override
    public ResponseEntity<Result<SetupStateVO>> startSetup(StartSetupDTO request) {
        return ResponseEntity.ok(Result.success(setup.start(request)));
    }

    @Override
    public ResponseEntity<Result<SetupStateVO>> resumeSetup(SetupLocationDTO request) {
        return ResponseEntity.ok(Result.success(setup.resume(request.getLocation())));
    }

    @Override
    public ResponseEntity<Result<SetupStateVO>> useExistingPlanningSpace(UseExistingPlanningSpaceDTO request) {
        return ResponseEntity.ok(Result.success(setup.useExisting(request)));
    }

    @Override
    public ResponseEntity<Result<PlanningSpaceVO>> getPlanningSpace() {
        return ResponseEntity.ok(Result.success(setup.planningSpace()));
    }
}
