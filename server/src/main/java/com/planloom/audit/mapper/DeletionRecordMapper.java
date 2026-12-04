package com.planloom.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.audit.model.entity.DeletionRecord;
import java.time.LocalDate;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 保存永久删除的无内容元数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DeletionRecordMapper extends BaseMapper<DeletionRecord> {
    /**
     * 读取指定对象的最新永久删除，按该操作记录的受影响业务日期匹配。
     *
     * @param type 实体类型
     * @param id 实体标识
     * @param field 指定字段，空值表示整行删除
     * @param operationAffectedBusinessDate 已记录的操作受影响业务日期
     * @return 最新的删除记录，找不到时为空
     */
    @Select("""
        SELECT d.* FROM deletion_record d
        JOIN execution_deletion_day e ON e.operation_id = d.operation_id
        WHERE d.entity_type = #{type} AND d.entity_id = #{id}
            AND d.field_name IS #{field} AND e.business_date = #{operationAffectedBusinessDate}
        ORDER BY d.deleted_at DESC, d.id DESC
        LIMIT 1
        """)
    public DeletionRecord latestExecutionDeletion(@Param("type") String type, @Param("id") long id,
        @Param("field") String field, @Param("operationAffectedBusinessDate") LocalDate operationAffectedBusinessDate);

    /**
     * 记录永久删除执行事实所影响的业务日。
     *
     * @param operation 删除操作标识
     * @param date 受影响的业务日期
     */
    @Insert("""
        INSERT INTO execution_deletion_day (business_date, operation_id)
        VALUES (#{date}, #{operation})
        ON CONFLICT (business_date, operation_id) DO NOTHING
        """)
    void addExecutionBusinessDay(@Param("operation") long operation, @Param("date") LocalDate date);
}
