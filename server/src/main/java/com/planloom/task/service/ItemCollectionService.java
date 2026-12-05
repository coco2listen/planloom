package com.planloom.task.service;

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

public interface ItemCollectionService {
    public ItemCollectionListVO list(Long taskId);

    public ItemCollectionVO create(CreateItemCollectionDTO input);

    public ItemCollectionDetailVO get(long collectionId);

    public void link(long taskId, long collectionId);

    public CollectionItemVO addItem(long collectionId, CreateCollectionItemDTO input);

    public CollectionItemVO updateItem(long collectionId, long itemId, UpdateCollectionItemDTO input);

    public ItemProcessingHistoryVO history(long collectionId, long itemId, Long taskId, String before);

    public ItemProcessingRecordVO record(long collectionId, long itemId, RecordItemProcessingDTO input);
}
