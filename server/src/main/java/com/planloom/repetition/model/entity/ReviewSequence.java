package com.planloom.repetition.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import java.time.LocalDate;
import java.util.List;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * 一个学完的任务或主题及其复习间隔。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ReviewSequence(
    @TableId(type = IdType.INPUT) long id, long taskId, ReviewSequenceStatus status, LocalDate baseBusinessDate,
    LocalDate learningBusinessDate, String intervalDays, String learningTopic, String learningContent,
    boolean manuallyEnded,
    long version, long createdAt, long updatedAt) {

    /** 显式学习事实优先，旧序列继续沿用正式完成确认的业务日期。 */
    public LocalDate reviewBaseDate() {
        return learningBusinessDate == null ? baseBusinessDate : learningBusinessDate;
    }

    /** 按轮次读取已保存的间隔。 */
    public List<Integer> intervals() {
        return JsonMapper.shared().readValue(intervalDays, new TypeReference<List<Integer>>() {});
    }

    /** 将已校验的间隔序列编码为数据库数组。 */
    public static String encodeIntervals(List<Integer> intervals) {
        return JsonMapper.shared().writeValueAsString(intervals);
    }
}
