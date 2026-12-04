package com.planloom.task.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.task.model.dto.CreateCollectionItemDTO;
import com.planloom.task.model.dto.CreateItemCollectionDTO;
import com.planloom.task.model.dto.RecordItemProcessingDTO;
import com.planloom.task.model.dto.UpdateCollectionItemDTO;
import com.planloom.task.model.vo.CollectionItemVO;
import com.planloom.task.model.vo.ItemCollectionDetailVO;
import com.planloom.task.model.vo.ItemCollectionListVO;
import com.planloom.task.model.vo.ItemCollectionVO;
import com.planloom.task.model.vo.ItemProcessingHistoryVO;
import com.planloom.task.model.vo.ItemProcessingRecordVO;
import com.planloom.task.service.ItemCollectionService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.recordId;

/**
 * 任务共用的条目集合及实际处理记录。
 *
 * @author silas
 * @since 2026-12-03
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ItemCollectionController {
    /** URL 中允许的资源标识格式。 */
    private static final String ID_PATTERN = "[0-9]{1,19}";

    private final ItemCollectionService collections;

    /**
     * 查找条目集合。
     *
     * @param taskId 可选的任务标识
     * @return 对应业务结果
     * @throws BusinessException 请求不符合业务约束时
     */
    @McpTool("list_item_collections")
    @Operation(summary = "查找条目集合",
        description = "List collection names and IDs. With taskId, return only collections linked to that task.")
    @GetMapping("/item-collections")
    public Result<ItemCollectionListVO> listItemCollections(
        @RequestParam(required = false) @Pattern(regexp = ID_PATTERN) String taskId) {

        return Result.success(collections.list(taskId == null ? null : recordId(taskId)));
    }

    /**
     * 新建条目集合。
     *
     * @param input 集合名称和首个任务
     * @param request 用于判定调用渠道的请求
     * @return 对应业务结果
     * @throws BusinessException 请求不符合业务约束时
     */
    @McpTool("create_item_collection")
    @Operation(summary = "新建条目集合",
        description = "Create a collection and link it to the named task in the same transaction.")
    @PostMapping("/item-collections")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ItemCollectionVO> createItemCollection(
        @Valid @RequestBody CreateItemCollectionDTO input, HttpServletRequest request) {

        return Result.success(collections.create(input, SecurityConfig.isMcp(request)));
    }

    /**
     * 读取条目集合。
     *
     * @param collectionId 集合标识
     * @return 对应业务结果
     * @throws BusinessException 请求不符合业务约束时
     */
    @McpTool("get_item_collection")
    @Operation(summary = "读取条目集合",
        description = "Read the current shared content of a collection. Processing records are available separately per item.")
    @GetMapping("/item-collections/{collectionId}")
    public Result<ItemCollectionDetailVO> getItemCollection(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId) {

        return Result.success(collections.get(recordId(collectionId)));
    }

    /**
     * 关联已有条目集合。
     *
     * @param taskId 任务标识
     * @param collectionId 集合标识
     * @param request 用于判定调用渠道的请求
     * @return 空成功结果
     * @throws BusinessException 请求不符合业务约束时
     */
    @McpTool("link_task_item_collection")
    @Operation(summary = "关联已有条目集合",
        description = "Link an existing collection to a task. Repeating the same association leaves one link and does not add processing records.")
    @PutMapping("/tasks/{taskId}/item-collections/{collectionId}")
    public Result<Void> linkTaskItemCollection(
        @PathVariable @Pattern(regexp = ID_PATTERN) String taskId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId, HttpServletRequest request) {

        collections.link(recordId(taskId), recordId(collectionId), SecurityConfig.isMcp(request));
        return Result.success(null);
    }

    /**
     * 新增集合条目。
     *
     * @param collectionId 集合标识
     * @param input 共享内容
     * @param request 用于判定调用渠道的请求
     * @return 对应业务结果
     * @throws BusinessException 请求不符合业务约束时
     */
    @McpTool("create_collection_item")
    @Operation(summary = "新增集合条目",
        description = "Add a trackable item to the shared collection.")
    @PostMapping("/item-collections/{collectionId}/items")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<CollectionItemVO> createCollectionItem(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId,
        @Valid @RequestBody CreateCollectionItemDTO input, HttpServletRequest request) {

        return Result.success(collections.addItem(recordId(collectionId), input, SecurityConfig.isMcp(request)));
    }

    /**
     * 修改集合条目。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param input 需要更新的字段
     * @param request 用于判定调用渠道的请求
     * @return 对应业务结果
     * @throws BusinessException 请求不符合业务约束时
     */
    @McpTool("update_collection_item")
    @Operation(summary = "修改集合条目",
        description = "Update only supplied shared fields. Null clears content. The item ID and existing processing records are retained.")
    @PatchMapping("/item-collections/{collectionId}/items/{itemId}")
    public Result<CollectionItemVO> updateCollectionItem(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String itemId,
        @Valid @RequestBody UpdateCollectionItemDTO input, HttpServletRequest request) {

        return Result.success(
            collections.updateItem(recordId(collectionId), recordId(itemId), input, SecurityConfig.isMcp(request)));
    }

    /**
     * 查询条目处理记录。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param taskId 可选的来源任务标识
     * @param before 分页游标
     * @return 对应业务结果
     * @throws BusinessException 请求不符合业务约束时
     */
    @McpTool("list_item_processing_records")
    @Operation(summary = "查询条目处理记录",
        description = "Read records across source tasks or for one source task, newest recorded first. Total counts the selected scope.")
    @GetMapping("/item-collections/{collectionId}/items/{itemId}/processing-records")
    public Result<ItemProcessingHistoryVO> listItemProcessingRecords(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String itemId,
        @RequestParam(required = false) @Pattern(regexp = ID_PATTERN) String taskId,
        @RequestParam(required = false) @Size(max = 128) String before) {

        return Result.success(collections.history(recordId(collectionId), recordId(itemId),
            taskId == null ? null : recordId(taskId), before));
    }

    /**
     * 记下实际处理。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param input 实际处理的来源与结果
     * @param request 用于判定调用渠道的请求
     * @return 对应业务结果
     * @throws BusinessException 请求不符合业务约束时
     */
    @McpTool("record_item_processing")
    @Operation(summary = "记下实际处理",
        description = "Record one confirmed occurrence, with its source task and actual business date. The task must already be linked to the collection.")
    @PostMapping("/item-collections/{collectionId}/items/{itemId}/processing-records")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ItemProcessingRecordVO> recordItemProcessing(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String itemId,
        @Valid @RequestBody RecordItemProcessingDTO input, HttpServletRequest request) {

        return Result.success(
            collections.record(recordId(collectionId), recordId(itemId), input, SecurityConfig.isMcp(request)));
    }
}
