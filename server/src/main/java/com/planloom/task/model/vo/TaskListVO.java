package com.planloom.task.model.vo;

import java.util.List;

public record TaskListVO(
    List<TaskListItemVO> items, long total) {

}
