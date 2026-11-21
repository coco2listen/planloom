package com.planloom.task.service;

import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.task.model.vo.TaskCompletionPreviewVO;
import com.planloom.task.model.vo.TaskCompletionResultVO;
import com.planloom.task.model.vo.TaskCompletionUndoPreviewVO;
import com.planloom.task.model.vo.TaskVO;
import java.time.Instant;

/**
 * 任务完成确认、撤销和归档的 Web 业务能力。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskCompletionService {
    /**
     * 核对当前版本，预览完成任务的影响。
     *
     * @param taskId 任务标识
     * @param input 当前版本
     * @return 任务完成的预览
     */
    public TaskCompletionPreviewVO preview(long taskId, VersionedActionDTO input);

    /**
     * 重新核对完成预览后确认任务完成。
     *
     * @param taskId 任务标识
     * @param input 版本和预览依据
     * @param key 幂等键
     * @return 完成确认结果
     */
    public TaskCompletionResultVO complete(long taskId, PreviewedActionDTO input, String key);

    /**
     * 在执行组合动作的同一个写事务中确认关联任务，沿用调用方操作记录。
     *
     * @param taskId 关联任务
     * @param input 版本和预览依据
     * @param operation 共用的操作记录
     * @param now 同一个业务时刻
     * @return 完成确认结果
     */
    public TaskCompletionResultVO completeLinked(long taskId, PreviewedActionDTO input, long operation, Instant now);

    /**
     * 读取原完成确认及任务的当前状态。
     *
     * @param operation 已提交的完成确认操作
     * @param now 当前读取时刻
     * @return 任务当前表示及原完成确认结果
     */
    public TaskCompletionResultVO replay(long operation, Instant now);

    /**
     * 核对当前版本，预览撤销完成的影响。
     *
     * @param taskId 任务标识
     * @param input 当前版本
     * @return 撤销完成的预览
     */
    public TaskCompletionUndoPreviewVO previewUndo(long taskId, VersionedActionDTO input);

    /**
     * 重新核对撤销预览，恢复待办并作废复习序列。
     *
     * @param taskId 任务标识
     * @param input 版本和预览依据
     * @param key 幂等键
     * @return 恢复待办的任务
     */
    public TaskVO undo(long taskId, PreviewedActionDTO input, String key);

    /**
     * 设置或清除已结束任务的归档标记。
     *
     * @param taskId 任务标识
     * @param input 当前版本
     * @param key 幂等键
     * @param archive 是否归档
     * @return 更新后的任务
     */
    public TaskVO setArchived(long taskId, VersionedActionDTO input, String key, boolean archive);
}
