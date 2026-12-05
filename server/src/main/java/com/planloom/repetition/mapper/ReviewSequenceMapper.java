package com.planloom.repetition.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Select;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

/**
 * 复习序列持久化。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ReviewSequenceMapper extends BaseMapper<ReviewSequence> {
    @Select("""
        SELECT sequence.id, sequence.task_id AS taskId, COALESCE(task.name, sequence.task_name) AS taskName,
          sequence.status, sequence.base_business_date AS baseDate, sequence.interval_days AS intervals,
          sequence.learning_topic AS topic, sequence.learning_content AS content,
          task.execution_scope AS scope, task.completion_criteria AS completionCriteria
        FROM review_sequence AS sequence LEFT JOIN task ON task.id = sequence.task_id
        WHERE sequence.id IN (SELECT value FROM json_each(#{ids}))
        """)
    List<ReviewSequenceFacts> references(String ids);

    record ReviewSequenceFacts(long id, Long taskId, String taskName, ReviewSequenceStatus status, LocalDate baseDate,
        String intervals, String topic, String content, String scope, String completionCriteria) {
        public List<Integer> intervalDays() {
            return JsonMapper.shared().readValue(intervals, new TypeReference<List<Integer>>() {});
        }
    }

    @Select("""
        SELECT id, task_id, status, base_business_date, NULL AS learning_business_date,
          interval_days, learning_topic, learning_content, status = 'ENDED' AS manually_ended,
          updated_at AS version, created_at, updated_at
        FROM review_sequence WHERE task_id = #{taskId} ORDER BY created_at DESC, id DESC
        """)
    List<ReviewSequence> taskSequences(long taskId);

    @Insert("""
        INSERT INTO review_sequence (id, task_id, base_business_date, interval_days, created_at, updated_at)
        VALUES (#{id}, #{taskId}, #{date}, #{intervals}, #{now}, #{now})
        """)
    int openTaskSequence(@Param("id") long id, @Param("taskId") long taskId, @Param("date") LocalDate date,
        @Param("intervals") String intervals, @Param("now") long now);

    @Update("UPDATE review_sequence SET status = 'VOIDED', updated_at = #{now} WHERE id = #{id}")
    int voidTaskSequence(@Param("id") long id, @Param("now") long now);

    @Update("UPDATE review_sequence SET task_name = #{name} WHERE task_id = #{id}")
    int preserveTaskName(@Param("id") long id, @Param("name") String name);

}
