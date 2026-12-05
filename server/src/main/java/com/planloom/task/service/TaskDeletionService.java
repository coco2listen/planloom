package com.planloom.task.service;

import com.planloom.task.model.vo.TaskDeletionPreviewVO;

public interface TaskDeletionService {
    public TaskDeletionPreviewVO preview(long id);

    public void delete(long id);
}
