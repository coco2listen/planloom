package com.planloom.repetition.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import java.time.LocalDate;
import java.util.List;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

public record ReviewSequence(
    @TableId(type = IdType.INPUT) Long id, Long taskId, String taskName, ReviewSequenceStatus status,
    LocalDate baseBusinessDate, String intervalDays, String learningTopic, String learningContent,
    long createdAt, long updatedAt) {

    public List<Integer> intervals() {
        return JsonMapper.shared().readValue(intervalDays, new TypeReference<List<Integer>>() {});
    }

    public static String encodeIntervals(List<Integer> intervals) {
        return JsonMapper.shared().writeValueAsString(intervals);
    }
}
