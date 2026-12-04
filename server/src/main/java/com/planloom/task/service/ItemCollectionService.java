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

/**
 * 管理任务共用条目内容，记录各任务实际发生的处理事实。
 *
 * @author silas
 * @since 2026-12-03
 */
public interface ItemCollectionService {
    /**
     * 查询集合。
     *
     * @param taskId 可选的关联任务标识
     * @return 符合条件的集合列表
     */
    public ItemCollectionListVO list(Long taskId);

    /**
     * 创建集合并关联首个任务。
     *
     * @param input 集合名称与首个任务
     * @return 新建集合
     */
    public ItemCollectionVO create(CreateItemCollectionDTO input);

    /**
     * 读取集合与其中的共享条目。
     *
     * @param collectionId 集合标识
     * @return 集合详情
     */
    public ItemCollectionDetailVO get(long collectionId);

    /**
     * 建立任务与已有集合的关联。
     *
     * @param taskId 任务标识
     * @param collectionId 集合标识
     */
    public void link(long taskId, long collectionId);

    /**
     * 新增共享条目。
     *
     * @param collectionId 集合标识
     * @param input 新条目内容
     * @return 新建条目
     */
    public CollectionItemVO addItem(long collectionId, CreateCollectionItemDTO input);

    /**
     * 按已提供字段更新共享条目。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param input 要写入的字段
     * @return 当前条目及版本
     */
    public CollectionItemVO updateItem(long collectionId, long itemId, UpdateCollectionItemDTO input);

    /**
     * 查询条目的处理事实。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param taskId 可选的来源任务标识
     * @param before 可选的上一页游标
     * @return 历史记录分页和筛选范围内的次数
     */
    public ItemProcessingHistoryVO history(long collectionId, long itemId, Long taskId, String before);

    /**
     * 记录确实在指定任务发生的处理。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param input 来源任务、日期及处理结果
     * @return 已写入的处理事实
     */
    public ItemProcessingRecordVO record(long collectionId, long itemId, RecordItemProcessingDTO input);
}
