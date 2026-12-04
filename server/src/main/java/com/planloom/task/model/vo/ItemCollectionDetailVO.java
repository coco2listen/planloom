package com.planloom.task.model.vo;

import java.util.List;

/**
 * 集合及其共享条目内容。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ItemCollectionDetailVO(String collectionId, String name, List<CollectionItemVO> items) {
}
