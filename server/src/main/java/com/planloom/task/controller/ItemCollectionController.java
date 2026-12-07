package com.planloom.task.controller;

import com.planloom.common.result.Result;
import com.planloom.task.model.dto.TaskRequestDTO.CreateCollectionItemDTO;
import com.planloom.task.model.dto.TaskRequestDTO.CreateItemCollectionDTO;
import com.planloom.task.model.dto.TaskRequestDTO.RecordItemProcessingDTO;
import com.planloom.task.model.dto.TaskRequestDTO.UpdateCollectionItemDTO;
import com.planloom.task.model.vo.TaskResponseVO.CollectionItemVO;
import com.planloom.task.model.vo.TaskResponseVO.ItemCollectionDetailVO;
import com.planloom.task.model.vo.TaskResponseVO.ItemCollectionListVO;
import com.planloom.task.model.vo.TaskResponseVO.ItemCollectionVO;
import com.planloom.task.model.vo.TaskResponseVO.ItemProcessingHistoryVO;
import com.planloom.task.model.vo.TaskResponseVO.ItemProcessingRecordVO;
import com.planloom.task.service.ItemCollectionService;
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

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ItemCollectionController {
    private static final String ID_PATTERN = "[0-9]{1,19}";

    private final ItemCollectionService collections;

    @GetMapping("/item-collections")
    public Result<ItemCollectionListVO> listItemCollections(
        @RequestParam(required = false) @Pattern(regexp = ID_PATTERN) String taskId) {

        return Result.success(collections.list(taskId == null ? null : recordId(taskId)));
    }

    @PostMapping("/item-collections")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ItemCollectionVO> createItemCollection(
        @Valid @RequestBody CreateItemCollectionDTO input) {

        return Result.success(collections.create(input));
    }

    @GetMapping("/item-collections/{collectionId}")
    public Result<ItemCollectionDetailVO> getItemCollection(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId) {

        return Result.success(collections.get(recordId(collectionId)));
    }

    @PutMapping("/tasks/{taskId}/item-collections/{collectionId}")
    public Result<Void> linkTaskItemCollection(
        @PathVariable @Pattern(regexp = ID_PATTERN) String taskId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId) {

        collections.link(recordId(taskId), recordId(collectionId));
        return Result.success(null);
    }

    @PostMapping("/item-collections/{collectionId}/items")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<CollectionItemVO> createCollectionItem(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId,
        @Valid @RequestBody CreateCollectionItemDTO input) {

        return Result.success(collections.addItem(recordId(collectionId), input));
    }

    @PatchMapping("/item-collections/{collectionId}/items/{itemId}")
    public Result<CollectionItemVO> updateCollectionItem(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String itemId,
        @Valid @RequestBody UpdateCollectionItemDTO input) {

        return Result.success(
            collections.updateItem(recordId(collectionId), recordId(itemId), input));
    }

    @GetMapping("/item-collections/{collectionId}/items/{itemId}/processing-records")
    public Result<ItemProcessingHistoryVO> listItemProcessingRecords(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String itemId,
        @RequestParam(required = false) @Pattern(regexp = ID_PATTERN) String taskId,
        @RequestParam(required = false) @Size(max = 128) String before) {

        return Result.success(collections.history(recordId(collectionId), recordId(itemId),
            taskId == null ? null : recordId(taskId), before));
    }

    @PostMapping("/item-collections/{collectionId}/items/{itemId}/processing-records")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ItemProcessingRecordVO> recordItemProcessing(
        @PathVariable @Pattern(regexp = ID_PATTERN) String collectionId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String itemId,
        @Valid @RequestBody RecordItemProcessingDTO input) {

        return Result.success(
            collections.record(recordId(collectionId), recordId(itemId), input));
    }
}
