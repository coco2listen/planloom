package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.dayplan.model.entity.Draft;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

/**
 * 查询和持久化某一业务日期的草稿。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DraftMapper extends BaseMapper<Draft> {
    /**
     * 查询指定业务日期当前处于活跃状态的草稿。
     *
     * @param date 目标业务日期
     * @return 当前草稿，没有匹配时为 {@code null}
     */
    public default Draft active(String date) {
        return selectOne(Wrappers.<Draft>query()
                .eq("business_date", date).eq("status", "ACTIVE"));
    }

    /**
     * 按标识倒序分页查询指定业务日的草稿。
     *
     * @param date 目标业务日期
     * @param status 草稿状态过滤条件，{@code null} 表示不限制状态
     * @param before 草稿标识的排他上界，{@code null} 表示从最新记录开始
     * @param limit 本页最多返回的记录数
     * @return 本页草稿行
     */
    public default List<Draft> page(String date, String status, Long before, int limit) {
        return selectPage(new Page<Draft>(1, limit, false), Wrappers.<Draft>query()
                .eq("business_date", date).eq(status != null, "status", status)
                .lt(before != null, "id", before).orderByDesc("id")).getRecords();
    }

    /**
     * 统计指定业务日符合状态过滤条件的草稿数。
     *
     * @param date 目标业务日期
     * @param status 草稿状态过滤条件，{@code null} 表示不限制状态
     * @return 符合条件的草稿总数
     * @throws ArithmeticException 草稿总数超出 {@code int} 的表示范围时
     */
    public default int count(String date, String status) {
        return Math.toIntExact(selectCount(Wrappers.<Draft>query()
                .eq("business_date", date).eq(status != null, "status", status)));
    }
}
