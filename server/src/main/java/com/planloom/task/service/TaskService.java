package com.planloom.task.service;

import com.planloom.task.model.dto.CreateIndependentTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import java.time.Instant;
import java.util.List;

/**
 * 任务创建及列表读取。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskService {
    /**
     * 在当前规划空间创建任务，支持既有目标与任务引用。
     *
     * @param request 创建内容
     * @param key 幂等键
     * @return 当前任务及版本
     */
    public TaskVO create(CreateTaskDTO request, String key);

    /**
     * 从 Web 创建独立任务。
     *
     * @param request 独立任务内容
     * @param key 幂等键
     * @return 当前任务及版本
     */
    public TaskVO createIndependent(CreateIndependentTaskDTO request, String key);

    /**
     * 在创建目标的事务中以正式标识写入所有嵌套任务。
     *
     * @param tasks 已解析临时引用的任务
     * @param operation 目标创建操作记录
     * @param now 同批对象的生效时间
     */
    public void createNested(List<NestedTask> tasks, long operation, Instant now);

    /**
     * 读取组合筛选后的平铺任务列表。
     *
     * @param query 规范化的查询条件
     * @return 每个任务一个条目
     */
    public TaskListVO list(TaskListQueryDTO query);

    /**
     * 嵌套任务的正式标识及解析后的创建内容。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record NestedTask(long taskId, CreateTaskDTO request) {
    }
}
