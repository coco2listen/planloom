package com.planloom.dayreview.mapper;

import com.planloom.dayreview.model.enums.DayNoteKind;
import java.util.List;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface DayNoteMapper {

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

    @Insert("""
        INSERT INTO day_note (business_date, kind, content, updated_at)
        VALUES (#{businessDate}, #{kind}, #{content}, #{updatedAt})
        ON CONFLICT (business_date, kind) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at
        WHERE day_note.content <> excluded.content
        """)
    int save(NoteRow note);

    @Delete("DELETE FROM day_note WHERE business_date = #{date} AND kind = #{kind}")
    int clear(@Param("date") String date, @Param("kind") DayNoteKind kind);

    record NoteRow(String businessDate, DayNoteKind kind, String content, long updatedAt) {
    }
}
