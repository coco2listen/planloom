package com.planloom.task.mapper;

import com.planloom.task.model.enums.TaskNoteKind;
import java.util.List;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface TaskNoteMapper {

    @Select("""
        SELECT stage_name, kind, content, updated_at FROM task_note
        WHERE task_id = #{taskId} AND (#{stageName} IS NULL OR stage_name = #{stageName})
        ORDER BY stage_name, CASE kind WHEN 'FACT' THEN 0 ELSE 1 END
        """)
    List<NoteRow> list(@Param("taskId") long taskId, @Param("stageName") String stageName);

    @Insert("""
        INSERT INTO task_note (task_id, stage_name, kind, content, updated_at)
        VALUES (#{taskId}, #{note.stageName}, #{note.kind}, #{note.content}, #{note.updatedAt})
        ON CONFLICT (task_id, stage_name, kind) DO UPDATE
        SET content = excluded.content, updated_at = excluded.updated_at
        WHERE task_note.content <> excluded.content
        """)
    int save(@Param("taskId") long taskId, @Param("note") NoteRow note);

    @Delete("DELETE FROM task_note WHERE task_id = #{taskId} AND stage_name = #{stageName} AND kind = #{kind}")
    int clear(@Param("taskId") long taskId, @Param("stageName") String stageName,
        @Param("kind") TaskNoteKind kind);

    @Delete("DELETE FROM task_note WHERE task_id = #{taskId}")
    int deleteForTask(@Param("taskId") long taskId);

    record NoteRow(String stageName, TaskNoteKind kind, String content, long updatedAt) {
    }
}
