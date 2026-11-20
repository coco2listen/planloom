package com.planloom.probe;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.generated.api.DayplanApi;
import com.planloom.generated.api.SettingsApi;
import com.planloom.generated.model.*;
import java.time.LocalDate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SettingsController implements SettingsApi {
    @Override
    public ResponseEntity<Result<HealthVO>> getHealth() {
        return ResponseEntity.ok(Result.ok(new HealthVO(HealthVO.ServiceEnum.PLANLOOM, ProcessHandle.current().pid())));
    }

    @Override
    public ResponseEntity<Result<AppShellVO>> getAppShell() {
        return ResponseEntity.ok(Result.ok(new AppShellVO(false, 0, 0)));
    }
}

@RestController
class DayplanController implements DayplanApi {
    @Override
    public ResponseEntity<Result<DayPlanVO>> getDayPlan(LocalDate businessDate) {
        throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.NOT_INITIALIZED, "规划空间尚未初始化");
    }

    /** ticket 15 Q29：尚未创建的单例子资源返回 200 与 data: null。 */
    @Override
    public ResponseEntity<Result<DraftVO>> getDraft(LocalDate businessDate) {
        return ResponseEntity.ok(Result.ok(null));
    }
}
