package com.planloom.task.model.enums;

/**
 * 任务对象的操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum TaskAction {
    /** 修改属性与执行详情。 */
    UPDATE_DETAILS,

    /** 暂停。 */
    PAUSE,

    /** 恢复。 */
    RESUME,

    /** 取消。 */
    CANCEL,

    /** 恢复已取消任务。 */
    RESTORE,

    /** 确认任务完成。 */
    COMPLETE,

    /** 撤销完成。 */
    UNDO_COMPLETION,

    /** 归档。 */
    ARCHIVE,

    /** 取消归档。 */
    UNARCHIVE,

    /** 永久删除。 */
    DELETE,

    /** 更正历史归属。 */
    CORRECT_ATTRIBUTION;

    /**
     * 按未归档任务的当前状态决定普通动作的目标状态。
     *
     * @param status 当前状态
     * @return 合法的目标状态，否则为空
     */
    public TaskStatus transitionFrom(TaskStatus status) {
        return switch (this) {
            case PAUSE -> status == TaskStatus.TODO ? TaskStatus.PAUSED : null;
            case RESUME -> status == TaskStatus.PAUSED ? TaskStatus.TODO : null;
            case CANCEL -> status == TaskStatus.TODO || status == TaskStatus.PAUSED ? TaskStatus.CANCELLED : null;
            case RESTORE -> status == TaskStatus.CANCELLED ? TaskStatus.TODO : null;
            default -> null;
        };
    }
}
