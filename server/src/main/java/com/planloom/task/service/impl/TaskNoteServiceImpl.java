package com.planloom.task.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.mapper.TaskNoteMapper;
import com.planloom.task.mapper.TaskNoteMapper.NoteRow;
import com.planloom.task.model.dto.UpdateTaskNoteDTO;
import com.planloom.task.model.vo.TaskNoteVO;
import com.planloom.task.model.vo.TaskNotesVO;
import com.planloom.task.service.TaskNoteService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 事务内维护任务和内部阶段的备注正文。
 *
 * @author silas
 * @since 2026-12-03
 */
@Service
@RequiredArgsConstructor
public class TaskNoteServiceImpl implements TaskNoteService {
    private final TaskMapper tasks;
    private final TaskNoteMapper notes;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public TaskNotesVO list(long taskId, String stageName) {
        requireTask(taskId, false);
        List<TaskNoteVO> items = notes.list(taskId, normalizedStage(stageName)).stream()
            .map(row -> view(taskId, row)).toList();
        return new TaskNotesVO(items, items.size());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskNoteVO update(long taskId, UpdateTaskNoteDTO change) {
        requireTask(taskId, true);
        String stage = normalizedStage(change.stageName());
        String stageKey = stage == null ? "" : stage;
        if (change.content().isBlank()) {
            notes.clear(taskId, stageKey, change.kind());
            return new TaskNoteVO(Long.toString(taskId), stage, change.kind(), null, null);
        }

        notes.save(taskId, new NoteRow(stageKey, change.kind(), change.content(), clock.millis()));
        return notes.list(taskId, stageKey).stream().filter(row -> row.kind() == change.kind())
            .map(row -> view(taskId, row)).findFirst().orElseThrow();
    }

    private static TaskNoteVO view(long taskId, NoteRow row) {
        return new TaskNoteVO(Long.toString(taskId), row.stageName().isEmpty() ? null : row.stageName(),
            row.kind(), row.content(), Instant.ofEpochMilli(row.updatedAt()).atOffset(ZoneOffset.UTC));
    }

    private static String normalizedStage(String stageName) {
        if (stageName == null) {
            return null;
        }
        String stage = stageName.strip();
        if (stage.isEmpty()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请输入内部阶段名称");
        }
        return stage;
    }

    private void requireTask(long taskId, boolean write) {
        if (tasks.selectActiveById(taskId) != null) {
            return;
        }
        if (write && tasks.wasDeleted(taskId)) {
            throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "任务已永久删除");
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
    }
}
