package com.planloom.execution.service;

import com.planloom.execution.model.vo.UnplannedActivityDeletionPreviewVO;

public interface UnplannedActivityDeletionService {
    public UnplannedActivityDeletionPreviewVO preview(long id);

    public void delete(long id);
}
