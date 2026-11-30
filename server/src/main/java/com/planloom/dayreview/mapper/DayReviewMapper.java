package com.planloom.dayreview.mapper;

import java.util.Map;
import java.util.Set;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 复盘首次确认及确认后的实际记录变更。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface DayReviewMapper {
    /** 首次确认及关联的原始操作。 */
    record Confirmation(long confirmedAt, long operationId) {
    }

    /**
     * 读取业务日期的首次确认。
     *
     * @param date 业务日期
     * @return 首次确认，尚未确认时为空
     */
    @Select("SELECT confirmed_at, operation_id FROM day_review_confirmation WHERE business_date = #{date}")
    Confirmation confirmation(@Param("date") String date);

    /**
     * 追加业务日期的首次确认。
     *
     * @param date 业务日期
     * @param confirmedAt 确认时刻（UTC 毫秒）
     * @param operationId 确认操作标识
     */
    @Insert("""
        INSERT INTO day_review_confirmation (business_date, confirmed_at, operation_id)
        VALUES (#{date}, #{confirmedAt}, #{operationId})
        """)
    void insertConfirmation(@Param("date") String date, @Param("confirmedAt") long confirmedAt,
        @Param("operationId") long operationId);

    /**
     * 从已读取执行载体的修订中查找确认后的最新实际记录变化。
     *
     * @param entities 执行实体类型及其标识，均已限定为该业务日期
     * @param confirmation 首次确认
     * @return 最新变化的时刻（UTC 毫秒），无变化时为空
     */
    Long lastExecutionUpdate(@Param("entities") Map<String, Set<Long>> entities,
        @Param("confirmation") Confirmation confirmation);

    /**
     * 查找首次确认后影响该业务日的最后一次执行记录删除。
     *
     * @param date 业务日期
     * @param confirmation 首次确认
     * @return 最新删除时刻（UTC 毫秒），无删除时为空
     */
    @Select("""
        SELECT MAX(operation.occurred_at)
        FROM execution_deletion_day AS affected
        JOIN operation_record AS operation ON operation.id = affected.operation_id
        WHERE affected.business_date = #{date} AND affected.operation_id > #{confirmation.operationId}
        """)
    Long lastExecutionDeletion(@Param("date") String date, @Param("confirmation") Confirmation confirmation);

    /**
     * 查找该业务日期首次确认之后的复习达标或撤销。
     *
     * @param date 业务日期
     * @param confirmation 首次确认
     * @return 最近达标或撤销的时刻（UTC 毫秒），无变化时为空
     */
    @Select("""
        SELECT MAX(COALESCE(revoked_at, confirmed_at))
        FROM review_pass
        WHERE completion_business_date = #{date}
            AND COALESCE(revoked_operation_id, operation_id) > #{confirmation.operationId}
        """)
    Long lastPassUpdate(@Param("date") String date, @Param("confirmation") Confirmation confirmation);
}
