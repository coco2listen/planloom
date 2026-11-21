package com.planloom.snapshot.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.snapshot.model.enums.SnapshotFailureCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 持久化规划空间快照的配置、生成状态及失效序列。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
public class SnapshotState {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Boolean includeNotes;
    private Long lastSuccessAt;
    private Long lastFailureAt;
    private SnapshotFailureCode lastFailureCode;
    private String lastFailureDetail;
    private Long staleSinceAt;
    private Boolean staleByDeletion;
    private Boolean staleByNotesExcluded;
    private Long invalidationSeq;
    private Long oldFileRemovedAt;
    private Long residueAt;
    private Long version;
    private Long updatedAt;
}
