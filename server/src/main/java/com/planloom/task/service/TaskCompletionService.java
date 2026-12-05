package com.planloom.task.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.task.model.vo.TaskCompletionPreviewVO;
import com.planloom.task.model.vo.TaskCompletionResultVO;
import com.planloom.task.model.vo.TaskCompletionUndoPreviewVO;
import com.planloom.task.model.vo.TaskVO;
import java.time.Instant;

public interface TaskCompletionService {
    public TaskCompletionPreviewVO preview(long taskId);

    public TaskCompletionResultVO complete(long taskId);

    public TaskCompletionResultVO completeLinked(long taskId, VersionedActionDTO input, Instant now);

    public TaskCompletionUndoPreviewVO previewUndo(long taskId);

    public TaskVO undo(long taskId);

    public TaskVO setArchived(long taskId, boolean archive);
}
