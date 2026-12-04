package com.planloom.task.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.mapper.CollectionItemMapper;
import com.planloom.task.mapper.ItemCollectionMapper;
import com.planloom.task.mapper.ItemProcessingRecordMapper;
import com.planloom.task.mapper.TaskItemCollectionMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.dto.CreateCollectionItemDTO;
import com.planloom.task.model.dto.CreateItemCollectionDTO;
import com.planloom.task.model.dto.RecordItemProcessingDTO;
import com.planloom.task.model.dto.UpdateCollectionItemDTO;
import com.planloom.task.model.entity.CollectionItem;
import com.planloom.task.model.entity.ItemCollection;
import com.planloom.task.model.entity.ItemProcessingRecord;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskItemCollection;
import com.planloom.task.model.vo.CollectionItemVO;
import com.planloom.task.model.vo.ItemCollectionDetailVO;
import com.planloom.task.model.vo.ItemCollectionListVO;
import com.planloom.task.model.vo.ItemCollectionVO;
import com.planloom.task.model.vo.ItemProcessingHistoryVO;
import com.planloom.task.model.vo.ItemProcessingRecordVO;
import com.planloom.task.service.ItemCollectionService;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.web.RecordIds.recordId;

/**
 * 在共享内容与来源任务的处理事实之间保持一致的持久化边界。
 *
 * @author silas
 * @since 2026-12-03
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ItemCollectionServiceImpl implements ItemCollectionService {
    /** 每次读取的处理记录数。 */
    private static final int HISTORY_PAGE_SIZE = 50;

    /** 共享内容的审计实体。 */
    private static final String COLLECTION = "ITEM_COLLECTION";
    /** 独立版本的条目审计实体。 */
    private static final String ITEM = "COLLECTION_ITEM";

    private final AuditService audit;
    private final TaskMapper tasks;
    private final ItemCollectionMapper collections;
    private final CollectionItemMapper items;
    private final TaskItemCollectionMapper links;
    private final ItemProcessingRecordMapper records;
    private final BusinessDayService businessDays;
    private final IdentifierGenerator identifiers;
    private final Clock clock;

    @Override
    public ItemCollectionListVO list(Long taskId) {
        List<ItemCollection> rows;
        if (taskId == null) {
            rows = collections.selectList(Wrappers.<ItemCollection>query().orderByAsc("id"));
        } else {
            requireTask(taskId);
            rows = collections.linkedTo(taskId);
        }
        return new ItemCollectionListVO(rows.stream().map(ItemCollectionServiceImpl::collectionView).toList(),
            rows.size());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ItemCollectionVO create(CreateItemCollectionDTO input, boolean mcp) {
        long taskId = recordId(input.taskId());
        requireTask(taskId);
        long id = identifiers.nextId(input).longValue();
        Instant now = clock.instant();
        ItemCollection row = new ItemCollection(id, requireLabel(input.name()), now.toEpochMilli());
        collections.insert(row);
        long operation = audit.operation("createItemCollection", mcp, now);
        audit.initialRevision(operation, COLLECTION, id, "name", row.name());
        addLink(taskId, id, operation);
        return collectionView(row);
    }

    @Override
    public ItemCollectionDetailVO get(long collectionId) {
        ItemCollection collection = requireCollection(collectionId);
        List<CollectionItemVO> contents = items.selectList(
            Wrappers.<CollectionItem>query().eq("collection_id", collectionId).orderByAsc("id"))
            .stream().map(ItemCollectionServiceImpl::itemView).toList();
        return new ItemCollectionDetailVO(Long.toString(collection.id()), collection.name(), contents);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void link(long taskId, long collectionId, boolean mcp) {
        requireTask(taskId);
        requireCollection(collectionId);
        if (!linked(taskId, collectionId)) {
            long operation = audit.operation("linkTaskItemCollection", mcp, clock.instant());
            addLink(taskId, collectionId, operation);
        }
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public CollectionItemVO addItem(long collectionId, CreateCollectionItemDTO input, boolean mcp) {
        requireCollection(collectionId);
        Instant now = clock.instant();
        CollectionItem row = new CollectionItem(identifiers.nextId(input).longValue(), collectionId,
            requireLabel(input.title()), input.content(), 0, now.toEpochMilli(), now.toEpochMilli());
        items.insert(row);
        long operation = audit.operation("createCollectionItem", mcp, now);
        audit.initialRevision(operation, ITEM, row.id(), "name", row.title());
        audit.initialRevision(operation, ITEM, row.id(), "content", row.content());
        return itemView(row);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public CollectionItemVO updateItem(long collectionId, long itemId, UpdateCollectionItemDTO input, boolean mcp) {
        CollectionItem row = requireItem(collectionId, itemId);
        boolean titleSent = provided(input.title());
        boolean contentSent = provided(input.content());
        if (!titleSent && !contentSent) {
            throw invalid("请提供需要修改的条目字段");
        }
        String title = titleSent ? requireLabel(input.title().get()) : row.title();
        String content = contentSent ? input.content().get() : row.content();
        if (Objects.equals(title, row.title()) && Objects.equals(content, row.content())) {
            return itemView(row);
        }
        Instant now = clock.instant();
        long version = row.version() + 1;
        items.update(Wrappers.<CollectionItem>update().eq("id", itemId)
            .set(titleSent, "title", title).set(contentSent, "content", content)
            .set("version", version).set("updated_at", now.toEpochMilli()));
        long operation = audit.operation("updateCollectionItem", mcp, now);
        if (!Objects.equals(title, row.title())) {
            audit.revision(operation, ITEM, itemId, version, "name", row.title(), title);
        }
        if (!Objects.equals(content, row.content())) {
            audit.revision(operation, ITEM, itemId, version, "content", row.content(), content);
        }
        return new CollectionItemVO(Long.toString(itemId), title, content, version);
    }

    @Override
    public ItemProcessingHistoryVO history(long collectionId, long itemId, Long taskId, String before) {
        requireItem(collectionId, itemId);
        QueryWrapper<ItemProcessingRecord> scope = Wrappers.<ItemProcessingRecord>query().eq("item_id", itemId)
            .eq(taskId != null, "task_id", taskId);
        long total = records.selectCount(scope);
        if (before != null) {
            HistoryPosition position = decodePosition(itemId, taskId, before);
            scope.and(candidate -> candidate.lt("recorded_at", position.recordedAt())
                .or(tie -> tie.eq("recorded_at", position.recordedAt()).lt("id", position.id())));
        }
        List<ItemProcessingRecord> rows = records.selectList(scope
            .orderByDesc("recorded_at", "id").last("LIMIT " + (HISTORY_PAGE_SIZE + 1)));
        boolean more = rows.size() > HISTORY_PAGE_SIZE;
        List<ItemProcessingRecord> window = more ? rows.subList(0, HISTORY_PAGE_SIZE) : rows;
        String next = more ? encodePosition(itemId, taskId, window.getLast()) : null;
        return new ItemProcessingHistoryVO(window.stream().map(ItemCollectionServiceImpl::recordView).toList(),
            total, next);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ItemProcessingRecordVO record(long collectionId, long itemId, RecordItemProcessingDTO input, boolean mcp) {
        CollectionItem item = requireItem(collectionId, itemId);
        Task task = requireTask(recordId(input.taskId()));
        if (!linked(task.id(), collectionId)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.FIELD_NOT_APPLICABLE,
                "请先将该条目集合关联到实际处理的任务");
        }
        Instant now = clock.instant();
        if (input.businessDate().isAfter(businessDays.currentDate(now))) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.FIELD_NOT_APPLICABLE,
                "处理日期不能晚于当前业务日期");
        }
        ItemProcessingRecord row = new ItemProcessingRecord(identifiers.nextId(input).longValue(), collectionId,
            itemId, task.id(), task.name(), input.businessDate(), input.result(), now.toEpochMilli());
        records.insert(row);
        long operation = audit.operation("recordItemProcessing", mcp, now);
        audit.revision(operation, ITEM, itemId, item.version(), "itemProcessing", null, Long.toString(row.id()));
        return recordView(row);
    }

    private static boolean provided(JsonNullable<?> field) {
        return field != null && field.isPresent();
    }

    private void addLink(long taskId, long collectionId, long operation) {
        links.insert(new TaskItemCollection(identifiers.nextId(collectionId).longValue(), taskId, collectionId));
        audit.initialRevision(operation, COLLECTION, collectionId, "linkedTask", Long.toString(taskId));
    }

    private boolean linked(long taskId, long collectionId) {
        return links.exists(Wrappers.<TaskItemCollection>query().eq("task_id", taskId)
            .eq("collection_id", collectionId));
    }

    private Task requireTask(long taskId) {
        Task task = tasks.selectActiveById(taskId);
        if (task == null) {
            throw missing("未找到任务");
        }
        return task;
    }

    private ItemCollection requireCollection(long id) {
        ItemCollection row = collections.selectById(id);
        if (row == null) {
            throw missing("未找到条目集合");
        }
        return row;
    }

    private CollectionItem requireItem(long collectionId, long itemId) {
        CollectionItem row = items.selectById(itemId);
        if (row == null || row.collectionId() != collectionId) {
            throw missing("未找到该集合中的条目");
        }
        return row;
    }

    private static String requireLabel(String value) {
        if (value == null || value.isBlank()) {
            throw invalid("名称不能为空");
        }
        return value;
    }

    private static BusinessException missing(String message) {
        return new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, message);
    }

    private static BusinessException invalid(String message) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, message);
    }

    private static ItemCollectionVO collectionView(ItemCollection row) {
        return new ItemCollectionVO(Long.toString(row.id()), row.name());
    }

    private static CollectionItemVO itemView(CollectionItem row) {
        return new CollectionItemVO(Long.toString(row.id()), row.title(), row.content(), row.version());
    }

    private static ItemProcessingRecordVO recordView(ItemProcessingRecord row) {
        return new ItemProcessingRecordVO(Long.toString(row.id()), Long.toString(row.taskId()), row.taskName(),
            row.businessDate(), row.result(), Instant.ofEpochMilli(row.recordedAt()));
    }

    private static String encodePosition(long itemId, Long taskId, ItemProcessingRecord row) {
        String cursor = itemId + ":" + taskId + ":" + row.recordedAt() + ":" + row.id();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(cursor.getBytes(StandardCharsets.UTF_8));
    }

    private static HistoryPosition decodePosition(long itemId, Long taskId, String cursor) {
        String scope = itemId + ":" + taskId + ":";
        try {
            String encoded = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
            if (encoded.startsWith(scope)) {
                int separator = encoded.indexOf(':', scope.length());
                if (separator > scope.length()) {
                    return new HistoryPosition(Long.parseLong(encoded.substring(scope.length(), separator)),
                        Long.parseLong(encoded.substring(separator + 1)));
                }
            }
        } catch (IllegalArgumentException exception) {
            throw invalid("处理记录分页游标无效");
        }
        throw invalid("处理记录分页游标无效");
    }

    private record HistoryPosition(long recordedAt, long id) {
    }
}
