package com.planloom.snapshot.model.vo;

import com.planloom.snapshot.model.enums.SnapshotFailureCode;
import java.time.OffsetDateTime;

/**
 * 最近一次已记录的快照生成失败。
 *
 * @author silas
 * @since 2026-11-21
 */
public record SnapshotFailureVO(OffsetDateTime at, SnapshotFailureCode code, String detail) {
}
