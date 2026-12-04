package com.planloom.task.service;

import com.planloom.common.exception.BusinessException;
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
     * @throws BusinessException 指定的关联任务不存在
     */
    public ItemCollectionListVO list(Long taskId);

    /**
     * 创建集合并关联首个任务。
     *
     * @param input 集合名称与首个任务
     * @param mcp 是否为通过鉴权的 MCP 请求
     * @return 新建集合
     * @throws BusinessException 任务标识无效、任务不存在或集合名称为空
     */
    public ItemCollectionVO create(CreateItemCollectionDTO input, boolean mcp);

    /**
     * 读取集合与其中的共享条目。
     *
     * @param collectionId 集合标识
     * @return 集合详情
     * @throws BusinessException 集合不存在
     */
    public ItemCollectionDetailVO get(long collectionId);

    /**
     * 建立任务与已有集合的关联。
     *
     * @param taskId 任务标识
     * @param collectionId 集合标识
     * @param mcp 是否为通过鉴权的 MCP 请求
     * @throws BusinessException 任务或集合不存在
     */
    public void link(long taskId, long collectionId, boolean mcp);

    /**
     * 新增共享条目。
     *
     * @param collectionId 集合标识
     * @param input 新条目内容
     * @param mcp 是否为通过鉴权的 MCP 请求
     * @return 新建条目
     * @throws BusinessException 集合不存在或条目名称为空
     */
    public CollectionItemVO addItem(long collectionId, CreateCollectionItemDTO input, boolean mcp);

    /**
     * 按已提供字段更新共享条目。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param input 要写入的字段
     * @param mcp 是否为通过鉴权的 MCP 请求
     * @return 当前条目及版本
     * @throws BusinessException 条目不属于指定集合、未提供要更新的字段或条目名称为空
     */
    public CollectionItemVO updateItem(long collectionId, long itemId, UpdateCollectionItemDTO input, boolean mcp);

    /**
     * 查询条目的处理事实。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param taskId 可选的来源任务标识
     * @param before 可选的上一页游标
     * @return 历史记录分页和筛选范围内的次数
     * @throws BusinessException 条目不属于指定集合或分页游标无效
     */
    public ItemProcessingHistoryVO history(long collectionId, long itemId, Long taskId, String before);

    /**
     * 记录确实在指定任务发生的处理。
     *
     * @param collectionId 集合标识
     * @param itemId 条目标识
     * @param input 来源任务、日期及处理结果
     * @param mcp 是否为通过鉴权的 MCP 请求
     * @return 已写入的处理事实
     * @throws BusinessException 条目不属于指定集合、来源任务无效或未关联集合、处理日期晚于当前业务日期
     */
    public ItemProcessingRecordVO record(long collectionId, long itemId, RecordItemProcessingDTO input, boolean mcp);
}
