package com.planloom.schedule.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.schedule.model.dto.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.SaveWeekTemplateDTO;
import com.planloom.schedule.model.dto.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.dto.WeekTemplateDraftDTO;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ActivityTagListVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.WeekTemplatePreviewVO;
import com.planloom.schedule.model.vo.WeekTemplateVO;
import com.planloom.schedule.model.vo.WeekTemplateVersionPageVO;
import com.planloom.schedule.model.vo.WeekTemplateVersionVO;
import com.planloom.settings.model.vo.AffectedScheduleExceptionVO;
import com.planloom.settings.service.BusinessDayService.Day;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/**
 * 读取有效作息与可分配预算，管理周模板、作息例外和活动标签。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface ScheduleService {
    /**
     * 在调用者的初始化事务中写入内置活动标签及默认作息设置。
     *
     * @param operationId 初始化操作记录标识
     * @param now 本次初始化统一采用的时刻
     * @throws org.springframework.transaction.IllegalTransactionStateException 缺少调用者事务时
     */
    public void initializeDefaults(long operationId, Instant now);

    /**
     * 解析一个业务日期的有效作息，作息例外优先于周模板。
     *
     * @param date 待解析的业务日期
     * @return 业务日实际区间、作息来源、时段及可分配预算
     */
    public EffectiveScheduleDayVO effectiveDay(LocalDate date);

    /**
     * 读取当前全局设置中要求的任务块休息分钟数。
     *
     * @return 相邻任务类计划项之间的最短间隔
     */
    public int restMinutes();

    /**
     * 按标识读取活动标签详情，支持停用标签。
     *
     * @param id 活动标签标识
     * @return 标签详情及其可执行操作
     * @throws com.planloom.common.exception.BusinessException 标识无效或活动标签不存在时
     */
    public ActivityTagVO tag(String id);

    /**
     * 批量读取活动标签详情，包含已停用但仍存在的标签。
     *
     * @param ids 待查活动标签标识集合
     * @return 按标识索引的标签详情，省略不存在的标识
     */
    public Map<Long, ActivityTagVO> tags(Set<Long> ids);

    /**
     * 批量读取作息、计划或执行引用的活动标签摘要。
     *
     * @param ids 待解析的活动标签标识集合
     * @return 按标识索引的标签引用，省略不存在的标识
     */
    public Map<Long, ActivityTagRefVO> tagReferences(Set<Long> ids);

    /**
     * 按标识解析单个活动标签引用，包括已停用的标签。
     *
     * @param id 活动标签标识
     * @return 标签引用摘要
     * @throws com.planloom.common.exception.BusinessException 标识无效或活动标签不存在时
     */
    public ActivityTagRefVO tagRef(String id);

    /**
     * 日界变更下受影响的作息例外及用于复核预览的基准。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ExceptionImpact(List<AffectedScheduleExceptionVO> exceptions, String basis) {
    }

    /**
     * 按拟议业务日区间重新解析生效日期起的作息例外，供日界变更预览使用。
     *
     * @param from 拟议配置的首个生效业务日期
     * @param resolver 将业务日期解析为拟议业务日区间的函数
     * @return 受影响的作息例外、覆盖诊断和预览基准
     */
    public ExceptionImpact previewExceptions(LocalDate from, Function<LocalDate, Day> resolver);

    /**
     * 读取指定业务日期的作息页面聚合数据。
     *
     * @param date 选定业务日期，空值使用当前业务日期
     * @return 周模板、选定日有效作息、例外、标签、设置及可执行操作
     */
    public SchedulePageVO page(LocalDate date);

    /**
     * 读取连续业务日期的有效作息和当前全局作息设置。
     *
     * @param from 首个业务日期，含当日
     * @param to 最后一个业务日期，含当日
     * @return 逐日有效作息与可分配预算，以及同一读快照中的当前设置
     * @throws com.planloom.common.exception.BusinessException 日期倒序或区间超过 31 个业务日期时
     */
    public EffectiveScheduleVO effective(LocalDate from, LocalDate to);

    /**
     * 按生效业务日期从新到旧分页读取周模板配置历史。
     *
     * @param before 上一页末尾的周模板版本标识，空值读取第一页
     * @param limit 每页最多返回的版本数
     * @return 版本摘要、总数及下一页游标
     * @throws com.planloom.common.exception.BusinessException 游标无效或指向不存在的周模板版本时
     */
    public WeekTemplateVersionPageVO versionHistory(String before, Integer limit);

    /**
     * 读取指定周模板版本的时段及覆盖状态。
     *
     * @param id 周模板版本标识
     * @return 该版本的周模板快照
     * @throws com.planloom.common.exception.BusinessException 标识无效或版本不存在时
     */
    public WeekTemplateVO version(String id);

    /**
     * 按所选类别和启停条件查询活动标签，内置标签排在前面。
     *
     * @param category 活动标签类别，空值表示全部类别
     * @param includeDisabled 是否包含已停用的标签
     * @return 匹配的活动标签及总数
     */
    public ActivityTagListVO listTags(ActivityTagCategory category, boolean includeDisabled);

    /**
     * 检查周模板候选的覆盖范围，计算各星期的首次生效日期和预算差值。
     *
     * @param request 候选时段、拟议生效日期及编辑基准
     * @return 周模板变更预览及保存时用于复核的预览基准
     * @throws com.planloom.common.exception.BusinessException 编辑基准无效、生效日期不可用、活动标签不可用或时段覆盖不完整时
     */
    public WeekTemplatePreviewVO preview(WeekTemplateDraftDTO request);

    /**
     * 创建或修改唯一的待生效周模板版本，并在同一事务中复核预览。
     *
     * @param key 幂等键
     * @param request 待保存的时段、生效日期、编辑基准和预览基准
     * @return 写入或重放的 HTTP 状态与周模板版本
     * @throws com.planloom.common.exception.BusinessException 幂等请求冲突、编辑基准或预览过期、生效日期或时段校验失败时
     */
    public Replay<WeekTemplateVersionVO> saveTemplate(String key, SaveWeekTemplateDTO request);

    /**
     * 创建类别固定的自定义活动标签，并记录字段初始值。
     *
     * @param key 幂等键
     * @param request 标签名称、类别、颜色及纳入计划设置
     * @return 写入或重放的 HTTP 状态与活动标签详情
     * @throws com.planloom.common.exception.BusinessException 名称无效、已存在同名启用标签、类别与纳入计划设置不符或幂等请求冲突时
     */
    public Replay<ActivityTagVO> createTag(String key, CreateActivityTagDTO request);

    /**
     * 局部修改允许编辑的活动标签字段，检查所提交字段的版本冲突。
     *
     * @param id 活动标签标识
     * @param key 幂等键
     * @param request 编辑版本及待修改字段
     * @return 更新后或重放得到的活动标签详情
     * @throws com.planloom.common.exception.BusinessException 标签不存在、字段无效或锁定、名称冲突、编辑版本冲突或幂等请求冲突时
     */
    public ActivityTagVO updateTag(String id, String key, UpdateActivityTagDTO request);

    /**
     * 切换活动标签的启停状态。停用前检查生效及待生效作息中的引用。
     *
     * @param id 活动标签标识
     * @param key 幂等键
     * @param request 启停操作的编辑版本
     * @param enabled 是否恢复启用，假值表示停用
     * @return 操作或重放后的活动标签详情
     * @throws com.planloom.common.exception.BusinessException 标签不存在、状态或版本冲突、标签仍被适用作息引用、名称或幂等请求冲突时
     */
    public ActivityTagVO setTagEnabled(String id, String key, VersionedActionDTO request, boolean enabled);

    /**
     * 局部修改专注、休息及深度研究建议设置，检查所提交字段的版本冲突。
     *
     * @param key 幂等键
     * @param request 编辑版本及待修改的设置
     * @return 更新后或重放得到的作息设置
     * @throws com.planloom.common.exception.BusinessException 缺少有效字段、编辑版本无效、版本冲突或幂等请求冲突时
     */
    public ScheduleSettingsVO updateSettings(String key, UpdateScheduleSettingsDTO request);

    /**
     * 为当前或未来业务日期创建覆盖整日的作息例外。
     *
     * @param key 幂等键
     * @param request 目标业务日期及覆盖整日的时段
     * @return 新建或重放得到的作息例外详情
     * @throws com.planloom.common.exception.BusinessException 日期不可编辑、周模板未配置、已有例外、时段校验失败或幂等请求冲突时
     */
    public ScheduleExceptionVO createException(String key, CreateScheduleExceptionDTO request);

    /**
     * 整体替换当前或未来业务日期的作息例外时段。
     *
     * @param id 作息例外标识
     * @param key 幂等键
     * @param request 编辑版本及用于替换的全部时段
     * @return 更新后或重放得到的作息例外详情
     * @throws com.planloom.common.exception.BusinessException 例外不存在、日期不可编辑、编辑版本或时段校验失败、版本或幂等请求冲突时
     */
    public ScheduleExceptionVO updateException(String id, String key, UpdateScheduleExceptionDTO request);

    /**
     * 删除当前或未来业务日期的作息例外，使该日恢复适用周模板。
     *
     * @param id 作息例外标识
     * @param key 幂等键
     * @param baseVersion 删除操作的编辑版本
     * @throws com.planloom.common.exception.BusinessException 例外不存在、日期不可编辑、编辑版本或覆盖校验失败、版本或幂等请求冲突时
     */
    public void deleteException(String id, String key, Long baseVersion);
}
