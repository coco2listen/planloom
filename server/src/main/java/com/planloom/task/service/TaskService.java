package com.planloom.task.service;

import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.task.model.dto.CreateRootTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.dto.UpdateTaskAttributionsDTO;
import com.planloom.task.model.dto.UpdateTaskDTO;
import com.planloom.task.model.dto.UpdateTaskDetailsDTO;
import com.planloom.task.model.enums.TaskAction;
import com.planloom.task.model.vo.TaskDetailVO;
import com.planloom.task.model.dto.TaskExecutionFactSearchDTO;
import com.planloom.task.model.vo.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import java.time.Instant;
import java.util.List;
import java.util.function.LongConsumer;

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
     * 从 Web 创建根任务。
     *
     * @param request 根任务内容
     * @param key 幂等键
     * @return 当前任务及版本
     */
    public TaskVO createRoot(CreateRootTaskDTO request, String key);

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
     * 读取任务详情及同一时刻的业务关系。
     *
     * @param id 任务标识
     * @param mcp 是否为 MCP 渠道
     * @return 任务详情
     */
    public TaskDetailVO detail(long id, boolean mcp);

    /**
     * 按业务日期倒序分页读取完整的任务执行记录。
     *
     * @param taskId 任务标识
     * @param before 下一页游标
     * @param limit 每页的业务日期数
     * @return 任务执行历史及日期总量
     */
    public TaskExecutionHistoryPageVO executionHistory(long taskId, String before, int limit);

    /**
     * 查找一项候选任务的执行事实并分页。
     *
     * @param taskId 任务标识
     * @param query 日期、字面文本及分页条件
     * @return 匹配的执行载体
     * @throws com.planloom.common.exception.BusinessException 任务不存在或查询无效
     */
    public TaskExecutionFactsPageVO searchExecutionFacts(long taskId, TaskExecutionFactSearchDTO query);

    /**
     * 从 MCP 修改任务属性和结构。
     *
     * @param id 任务标识
     * @param request 待合并的属性及结构
     * @param key 幂等键
     * @return 原操作标识及当前任务
     */
    public Receipt<TaskVO> update(long id, UpdateTaskDTO request, String key);

    /**
     * 从 Web 修改任务属性和执行详情。
     *
     * @param id 任务标识
     * @param request 待合并的属性
     * @param key 幂等键
     * @return 原操作标识及当前任务
     */
    public Receipt<TaskVO> updateDetails(long id, UpdateTaskDetailsDTO request, String key);

    /**
     * 替换根任务当前归属，并在同一生效时刻更新整棵子树的有效归属区间。
     *
     * @param id 根任务标识
     * @param request 完整归属与版本依据
     * @param key 幂等键
     * @return 写入后的任务
     * @throws com.planloom.common.exception.BusinessException 版本冲突、任务状态或归属不合法
     */
    public TaskVO updateAttributions(long id, UpdateTaskAttributionsDTO request, String key);

    /**
     * 暂停、恢复、取消任务或将已取消任务恢复为待办。
     *
     * @param id 任务标识
     * @param action 生命周期动作
     * @param request 版本依据
     * @param key 幂等键
     * @param mcp 是否为 MCP 渠道
     * @return 当前任务
     */
    public TaskVO transition(long id, TaskAction action, VersionedActionDTO request, String key, boolean mcp);

    /**
     * 验证任务范围修改。
     *
     * @param taskId 任务标识
     * @param request 需要应用的字段
     * @param now 确认时刻
     * @return 在当前审批事务中以确认操作标识执行的写入
     */
    public LongConsumer prepareRouteScope(long taskId, UpdateTaskDetailsDTO request, Instant now);

    /**
     * 验证任务取消。
     *
     * @param taskId 任务标识
     * @param now 确认时刻
     * @return 在当前审批事务中以确认操作标识执行的写入
     */
    public LongConsumer prepareRouteCancellation(long taskId, Instant now);

    /**
     * 嵌套任务的正式标识及解析后的创建内容。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record NestedTask(long taskId, CreateTaskDTO request) {
    }
}
