package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.ItemCollection;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ItemCollectionMapper extends BaseMapper<ItemCollection> {
    @Select("""
        SELECT c.* FROM item_collection c
          JOIN task_item_collection link ON link.collection_id = c.id
          WHERE link.task_id = #{taskId}
          ORDER BY c.id
        """)
    List<ItemCollection> linkedTo(long taskId);

}
