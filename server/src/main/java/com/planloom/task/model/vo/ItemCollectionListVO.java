package com.planloom.task.model.vo;

import java.util.List;

/**
 * 可复用的集合列表。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ItemCollectionListVO(List<ItemCollectionVO> items, long total) {
}
