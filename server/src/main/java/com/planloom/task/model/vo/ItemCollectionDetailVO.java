package com.planloom.task.model.vo;

import java.util.List;

public record ItemCollectionDetailVO(String collectionId, String name, List<CollectionItemVO> items) {
}
