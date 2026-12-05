package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record CollectionItemVO(String itemId, String title, @JsonInclude(ALWAYS) String content) {
}
