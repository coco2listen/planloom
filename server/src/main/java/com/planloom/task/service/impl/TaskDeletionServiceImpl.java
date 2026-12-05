package com.planloom.task.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.DeletionBlockerVO.Kind;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.execution.service.ExecutionService;
import com.planloom.repetition.service.ReviewSequenceService;
import com.planloom.task.mapper.ItemProcessingRecordMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.mapper.TaskMapper.TaskReferenceRow;
import com.planloom.task.mapper.TaskNoteMapper;
import com.planloom.task.model.entity.ItemProcessingRecord;
import com.planloom.task.model.vo.TaskDeletionPreviewVO;
import com.planloom.task.service.TaskDeletionService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TaskDeletionServiceImpl implements TaskDeletionService {
    private final TaskMapper tasks;
    private final TaskNoteMapper notes;
    private final ItemProcessingRecordMapper processingRecords;
    private final DayPlanItemLookupService plans;
    private final ExecutionService execution;
    private final ReviewSequenceService repetition;
    private final DecisionService decisions;

    @Override
    @Transactional(readOnly = true)
    public TaskDeletionPreviewVO preview(long id) {
        require(id);
        List<DeletionBlockerVO> blockers = blockers(id);
        int noteCount = notes.list(id, null).size();
        return new TaskDeletionPreviewVO(blockers.isEmpty(), blockers, List.of(),
            noteCount == 0 ? null : noteCount);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void delete(long id) {
        TaskReferenceRow task = require(id);
        List<DeletionBlockerVO> blockers = blockers(id);
        if (!blockers.isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "任务仍有子任务",
                problem -> problem.setDeletionBlockers(blockers));
        }
        plans.preserveDeletedTaskName(id, task.name());
        execution.preserveDeletedTaskName(id, task.name());
        repetition.preserveDeletedTaskName(id, task.name());
        processingRecords.update(Wrappers.<ItemProcessingRecord>update()
            .eq("task_id", id).set("task_name", task.name()));
        decisions.unlinkDeletedTarget(LinkTargetType.TASK, id);
        tasks.deleteById(id);
    }

    private List<DeletionBlockerVO> blockers(long id) {
        List<PreviewRefVO> refs = tasks.children(id).stream()
            .map(child -> new PreviewRefVO(RefTargetType.TASK, Long.toString(child.id()), child.name(), false))
            .toList();
        return refs.isEmpty() ? List.of()
            : List.of(new DeletionBlockerVO(Kind.SUBTASKS, refs.size(), null, List.of(), refs));
    }

    private TaskReferenceRow require(long id) {
        TaskReferenceRow task = tasks.reference(id);
        if (task != null) {
            return task;
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到任务");
    }
}
