package com.planloom.dayreview.mapper;

import com.planloom.dayreview.model.enums.DayNoteKind;
import java.util.List;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 按业务日期及明确筛选条件读写日期备注。
 *
 * @author silas
 * @since 2026-12-03
 */
@Mapper
public interface DayNoteMapper {

    /**
     * 按指定的业务日期、备注种类和字面正文筛选。
     *
     * @param from 含起始业务日期
     * @param to 含终止业务日期
     * @param kind 可选备注种类
     * @param query 可选字面正文
     * @return 按业务日期倒序排列的备注
     */
    @Select("""
        <script>
        SELECT business_date, kind, content, updated_at FROM day_note
        <where>
            <if test="from != null">business_date &gt;= #{from}</if>
            <if test="to != null">AND business_date &lt;= #{to}</if>
            <if test="kind != null">AND kind = #{kind}</if>
            <if test="query != null">AND instr(content, #{query}) &gt; 0</if>
        </where>
        ORDER BY business_date DESC, CASE kind WHEN 'FACT' THEN 0 WHEN 'DATE_REQUIREMENT' THEN 1 ELSE 2 END
        </script>
        """)
    List<NoteRow> list(@Param("from") String from, @Param("to") String to, @Param("kind") DayNoteKind kind,
        @Param("query") String query);

    /**
     * 保存一条备注，正文相同则保留原更新时间。
     *
     * @param note 备注
     * @return 受影响的行数
     */
    @Insert("""
        INSERT INTO day_note (business_date, kind, content, updated_at)
        VALUES (#{businessDate}, #{kind}, #{content}, #{updatedAt})
        ON CONFLICT (business_date, kind) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at
        WHERE day_note.content <> excluded.content
        """)
    int save(NoteRow note);

    /**
     * 清空指定日期、指定种类的备注。
     *
     * @param date 业务日期
     * @param kind 备注种类
     * @return 受影响的行数
     */
    @Delete("DELETE FROM day_note WHERE business_date = #{date} AND kind = #{kind}")
    int clear(@Param("date") String date, @Param("kind") DayNoteKind kind);

    /**
     * 日期备注的持久化行。
     *
     * @author silas
     * @since 2026-12-03
     */
    record NoteRow(String businessDate, DayNoteKind kind, String content, long updatedAt) {
    }
}
