package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.ItemCollection;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

/**
 * 多项任务共用的条目集合的持久化访问。
 *
 * @author silas
 * @since 2026-12-03
 */
@Mapper
public interface ItemCollectionMapper extends BaseMapper<ItemCollection> {
    /**
     * 查找指定任务当前关联的集合。
     *
     * @param taskId 任务标识
     * @return 按集合标识排序的集合
     */
    @Select("""
        SELECT c.* FROM item_collection c
          JOIN task_item_collection link ON link.collection_id = c.id
          WHERE link.task_id = #{taskId}
          ORDER BY c.id
        """)
    List<ItemCollection> linkedTo(long taskId);

}
