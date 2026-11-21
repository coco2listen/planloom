package com.planloom.snapshot.model.enums;

/**
 * 可以公开显示的快照生成失败原因。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum SnapshotFailureCode {
    /** 写入所需空间不足。 */
    DISK_FULL,
    /** 没有执行所需文件操作的权限。 */
    PERMISSION_DENIED,
    /** 文件系统不支持原子替换。 */
    ATOMIC_REPLACE_UNSUPPORTED,
    /** 生成操作超时。 */
    TIMEOUT,
    /** 文件操作或发布事务失败。 */
    IO_ERROR,
    /** 读取快照数据失败。 */
    DATA_READ_FAILED
}
