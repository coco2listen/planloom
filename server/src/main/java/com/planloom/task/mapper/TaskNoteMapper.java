package com.planloom.task.mapper;

import com.planloom.task.model.enums.TaskNoteKind;
import java.util.List;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 按任务、内部阶段和种类定位备注正文。
 *
 * @author silas
 * @since 2026-12-03
 */
@Mapper
public interface TaskNoteMapper {

    /**
     * 按任务和可选阶段读取有效备注，任务级备注在阶段之前。
     *
     * @param taskId 任务标识
     * @param stageName 阶段名，空引用表示读取该任务的全部备注
     * @return 备注记录
     */
    @Select("""
        SELECT stage_name, kind, content, updated_at FROM task_note
        WHERE task_id = #{taskId} AND (#{stageName} IS NULL OR stage_name = #{stageName})
        ORDER BY stage_name, CASE kind WHEN 'FACT' THEN 0 ELSE 1 END
        """)
    List<NoteRow> list(@Param("taskId") long taskId, @Param("stageName") String stageName);

    /**
     * 保存一个备注。正文未发生变化时保留原更新时间。
     *
     * @param taskId 任务标识
     * @param note 备注
     * @return 受影响的行数
     */
    @Insert("""
        INSERT INTO task_note (task_id, stage_name, kind, content, updated_at)
        VALUES (#{taskId}, #{note.stageName}, #{note.kind}, #{note.content}, #{note.updatedAt})
        ON CONFLICT (task_id, stage_name, kind) DO UPDATE
        SET content = excluded.content, updated_at = excluded.updated_at
        WHERE task_note.content <> excluded.content
        """)
    int save(@Param("taskId") long taskId, @Param("note") NoteRow note);

    /**
     * 清空一个备注。
     *
     * @param taskId 任务标识
     * @param stageName 阶段名，空字符串表示任务级
     * @param kind 备注种类
     * @return 受影响的行数
     */
    @Delete("DELETE FROM task_note WHERE task_id = #{taskId} AND stage_name = #{stageName} AND kind = #{kind}")
    int clear(@Param("taskId") long taskId, @Param("stageName") String stageName,
        @Param("kind") TaskNoteKind kind);

    /**
     * 随任务永久删除其全部备注。
     *
     * @param taskId 任务标识
     * @return 删除行数
     */
    @Delete("DELETE FROM task_note WHERE task_id = #{taskId}")
    int deleteForTask(@Param("taskId") long taskId);

    /**
     * 备注持久化记录。
     *
     * @author silas
     * @since 2026-12-03
     */
    record NoteRow(String stageName, TaskNoteKind kind, String content, long updatedAt) {
    }
}
