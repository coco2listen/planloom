package com.planloom.task.service;

import com.planloom.task.model.dto.UpdateTaskNoteDTO;
import com.planloom.task.model.vo.TaskNoteVO;
import com.planloom.task.model.vo.TaskNotesVO;

public interface TaskNoteService {

    public TaskNotesVO list(long taskId, String stageName);

    public TaskNoteVO update(long taskId, UpdateTaskNoteDTO change);
}
