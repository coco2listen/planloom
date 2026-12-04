package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 条目的共享内容和当前版本。
 *
 * @author silas
 * @since 2026-12-03
 */
public record CollectionItemVO(String itemId, String title, @JsonInclude(ALWAYS) String content, long version) {
}
