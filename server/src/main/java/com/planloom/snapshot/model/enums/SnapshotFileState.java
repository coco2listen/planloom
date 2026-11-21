package com.planloom.snapshot.model.enums;

/**
 * 正式快照文件的当前状态，与生成任务是否正在运行分别记录。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum SnapshotFileState {
    /** 没有可用的快照，也没有待处理的失效。 */
    NONE,
    /** 受管文件已覆盖当前已处理的失效。 */
    CURRENT,
    /** 仍需重新生成或核实旧文件。 */
    STALE,
    /** 生成失败后已核实旧文件不存在。 */
    REMOVED,
    /** 生成失败且无法移除旧文件。 */
    RESIDUE
}
