package com.planloom.setup.service;

import com.planloom.generated.model.PlanningSpaceVO;
import com.planloom.generated.model.SetupLocationCheckVO;
import com.planloom.generated.model.SetupStateVO;
import com.planloom.generated.model.StartSetupDTO;
import com.planloom.generated.model.UseExistingPlanningSpaceDTO;

public interface SetupService {
    public SetupStateVO state();
    public SetupLocationCheckVO check(String input);
    public SetupStateVO start(StartSetupDTO request);
    public SetupStateVO resume(String input);
    public SetupStateVO useExisting(UseExistingPlanningSpaceDTO request);
    public PlanningSpaceVO planningSpace();
}
