package com.planloom.probe;

import com.planloom.common.exception.BusinessException;
import com.planloom.generated.model.VersionConflict;

public class VersionConflictException extends BusinessException {
    private final VersionConflict conflict;

    public VersionConflictException(BusinessException base, VersionConflict conflict) {
        super(base.status(), base.code(), base.getMessage());
        this.conflict = conflict;
    }

    public VersionConflict conflict() { return conflict; }
}
