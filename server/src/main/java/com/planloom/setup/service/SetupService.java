package com.planloom.setup.service;

import com.planloom.setup.model.dto.StartSetupDTO;
import com.planloom.setup.model.dto.UseExistingPlanningSpaceDTO;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.model.vo.SetupLocationCheckVO;
import com.planloom.setup.model.vo.SetupStateVO;

public interface SetupService {
    public SetupStateVO state();
    public SetupLocationCheckVO check(String input);
    public SetupStateVO start(StartSetupDTO request);
    public SetupStateVO resume(String input);
    public SetupStateVO useExisting(UseExistingPlanningSpaceDTO request);
    public PlanningSpaceVO planningSpace();
}
