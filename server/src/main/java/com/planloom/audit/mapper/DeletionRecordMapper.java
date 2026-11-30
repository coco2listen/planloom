package com.planloom.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.audit.model.entity.DeletionRecord;
import java.time.LocalDate;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 保存永久删除的无内容元数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DeletionRecordMapper extends BaseMapper<DeletionRecord> {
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
