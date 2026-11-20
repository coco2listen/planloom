package com.planloom.setup.service;

import com.planloom.generated.model.PlanningSpaceVO;
import com.planloom.generated.model.SetupLocationCheckVO;
import com.planloom.generated.model.SetupStateVO;
import com.planloom.generated.model.StartSetupDTO;
import com.planloom.generated.model.UseExistingPlanningSpaceDTO;

public interface SetupService {
    SetupStateVO state();
    SetupLocationCheckVO check(String input);
    SetupStateVO start(StartSetupDTO request);
    SetupStateVO resume(String input);
    SetupStateVO useExisting(UseExistingPlanningSpaceDTO request);
    PlanningSpaceVO planningSpace();
}
