package com.planloom.task.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.DeletionBlockerVO.Kind;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.goal.service.GoalAttributionService;
import com.planloom.task.mapper.ItemProcessingRecordMapper;
import com.planloom.task.mapper.TaskDeletionMapper;
import com.planloom.task.mapper.TaskDeletionMapper.DatedReference;
import com.planloom.task.mapper.TaskDeletionMapper.Execution;
import com.planloom.task.mapper.TaskGoalLinkMapper;
import com.planloom.task.mapper.TaskGoalPeriodMapper;
import com.planloom.task.mapper.TaskItemCollectionMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.mapper.TaskMapper.DependencyRow;
import com.planloom.task.mapper.TaskNoteMapper;
import com.planloom.task.mapper.TaskNoteMapper.NoteRow;
import com.planloom.task.model.entity.ItemProcessingRecord;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.model.entity.TaskGoalPeriod;
import com.planloom.task.model.entity.TaskItemCollection;
import com.planloom.task.model.vo.TaskDeletionPreviewVO;
import com.planloom.task.service.TaskDeletionService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.goal.service.GoalChangeSupport.ref;

/**
 * 在同一事务中确认任务永久删除影响，并清理任务、归属、关联及其历史。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class TaskDeletionServiceImpl implements TaskDeletionService {
    private final TaskMapper tasks;
    private final TaskNoteMapper notes;
    private final ItemProcessingRecordMapper processingRecords;
    private final TaskItemCollectionMapper itemCollectionLinks;
    private final TaskDeletionMapper facts;
    private final TaskGoalLinkMapper links;
    private final TaskGoalPeriodMapper periods;
    private final GoalAttributionService goals;
    private final DecisionService decisions;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public TaskDeletionPreviewVO preview(long id) {
        return inspect(require(id));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void delete(long id) {
        Task task = require(id);
        TaskDeletionPreviewVO preview = inspect(task);
        if (!preview.deletable()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "引用或业务历史阻止永久删除",
                problem -> problem.setDeletionBlockers(preview.blockers()));
        }

        Instant now = clock.instant();
        decisions.unlinkDeletedTarget(LinkTargetType.TASK, id, now);
        links.delete(Wrappers.<TaskGoalLink>query().eq("task_id", id));
        periods.delete(Wrappers.<TaskGoalPeriod>query().eq("task_id", id));
        notes.deleteForTask(id);
        itemCollectionLinks.delete(Wrappers.<TaskItemCollection>query().eq("task_id", id));
        tasks.deleteById(id);
    }

    private TaskDeletionPreviewVO inspect(Task task) {
        long id = task.id();
        List<DeletionBlockerVO> blockers = blockers(id);
        List<TaskGoalLink> attributions = links.selectList(Wrappers.<TaskGoalLink>query()
            .eq("task_id", id).orderByAsc("goal_id"));
        List<Long> goalIds = attributions.stream().map(TaskGoalLink::goalId).toList();
        List<PreviewRefVO> goalRefs = goals.previewReferences(Set.copyOf(goalIds)).values().stream()
            .sorted(Comparator.comparingLong(goal -> Long.parseLong(goal.id()))).toList();
        List<NoteRow> ownedNotes = notes.list(id, null);
        return new TaskDeletionPreviewVO(blockers.isEmpty(), blockers, goalRefs,
            ownedNotes.isEmpty() ? null : ownedNotes.size());
    }

    private List<DeletionBlockerVO> blockers(long id) {
        List<DatedReference> planned = facts.planItems(id);
        List<DatedReference> unplanned = facts.unplanned(id);
        List<Long> planItems = planned.stream().map(DatedReference::id).distinct().toList();
        List<Execution> execution = Stream.concat(facts.plannedSegments(planItems.toString()).stream(),
            facts.unplannedSegments(id).stream()).toList();
        List<Task> children = tasks.selectList(Wrappers.<Task>query().eq("parent_id", id).orderByAsc("id"));
        List<DependencyRow> dependencies = tasks.related(id, true);
        List<Long> evidence = facts.evidence(id);
        List<Long> sequences = facts.sequences(id);
        List<Long> corrections = facts.corrections(id);
        List<DeletionBlockerVO> items = new ArrayList<>();
        addExecution(items, execution, unplanned);
        if (!planned.isEmpty()) {
            items.add(new DeletionBlockerVO(Kind.PLAN_REFERENCES, planned.size(), null,
                planned.stream().map(DatedReference::businessDate).distinct().sorted().toList(), List.of()));
        }
        addRefs(items, Kind.SUBTASKS,
            children.stream().map(child -> ref(RefTargetType.TASK, child.id(), child.name())).toList());
        addRefs(items, Kind.DEPENDENCY_REFERENCES,
            dependencies.stream().map(edge -> ref(RefTargetType.TASK, edge.id(), edge.name())).toList());
        addCount(items, Kind.EVIDENCE_REFERENCES, evidence.size());
        addCount(items, Kind.REVIEW_SEQUENCE, sequences.size());
        addCount(items, Kind.ATTRIBUTION_CORRECTIONS, corrections.size());
        addCount(items, Kind.ITEM_PROCESSING_RECORDS, processingRecords.selectCount(
            Wrappers.<ItemProcessingRecord>query().eq("task_id", id)));
        return items;
    }

    private static void addExecution(List<DeletionBlockerVO> items, List<Execution> execution,
        List<DatedReference> unplanned) {
        if (execution.isEmpty() && unplanned.isEmpty()) {
            return;
        }
        List<Long> seconds = execution.stream().map(Execution::seconds).filter(Objects::nonNull).toList();
        Long total = seconds.isEmpty() ? null : Long.valueOf(seconds.stream().mapToLong(Long::longValue).sum());
        List<LocalDate> dates = Stream.concat(execution.stream().map(Execution::businessDate),
            unplanned.stream().map(DatedReference::businessDate)).distinct().sorted().toList();
        items.add(new DeletionBlockerVO(Kind.EXECUTION_RECORDS, Math.max(execution.size(), unplanned.size()),
            total, dates, List.of()));
    }

    private static void addRefs(List<DeletionBlockerVO> items, Kind kind, List<PreviewRefVO> refs) {
        if (!refs.isEmpty()) {
            items.add(new DeletionBlockerVO(kind, refs.size(), null, List.of(), refs));
        }
    }

    private static void addCount(List<DeletionBlockerVO> items, Kind kind, long count) {
        if (count > 0) {
            items.add(new DeletionBlockerVO(kind, count, null, List.of(), List.of()));
        }
    }

    private Task require(long id) {
        Task task = tasks.selectActiveById(id);
        if (task != null) {
            return task;
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到任务");
    }

}
