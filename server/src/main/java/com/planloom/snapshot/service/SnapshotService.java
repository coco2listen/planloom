package com.planloom.snapshot.service;

import com.planloom.snapshot.model.vo.SnapshotStatusVO;

/**
 * 读取快照状态以及生成规划空间的 HTML 只读快照。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface SnapshotService {
    /**
     * 读取最近状态、备注开关和实际文件位置。
     *
     * @return 当前快照状态
     */
    public SnapshotStatusVO status();

    /**
     * 手动请求一致的快照并等待发布结果。
     *
     * @return 发布后读取的快照状态
     */
    public SnapshotStatusVO generate();

    /**
     * 在业务事务提交后同步刷新。生成失败留在快照状态，不改变已提交的业务结果。
     *
     * @return 此次是否成功发布
     */
    public boolean refreshAfterCommit();

    /**
     * 启动时清理可识别的临时 HTML，并在同一次生成中处理遗留失效与当前快照。
     *
     * @return 是否已发布
     */
    public boolean refreshOnStartup();
}
