package com.planloom.schedule.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.schedule.model.dto.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.SaveScheduleTemplateDTO;
import com.planloom.schedule.model.dto.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ActivityTagListVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.ScheduleTemplateHistoryVO;
import com.planloom.schedule.model.vo.ScheduleTemplateVersionVO;
import com.planloom.settings.service.BusinessDayService.Day;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import org.jspecify.annotations.Nullable;

/**
 * 读取有效作息与可分配预算，管理作息模板、作息例外和活动标签。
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
     * 解析一个业务日期的有效作息，作息例外优先于作息模板。
     *
     * @param date 待解析的业务日期
     * @return 业务日实际区间、作息来源、时段及可分配预算
     */
    public EffectiveScheduleDayVO effectiveDay(LocalDate date);

    /**
     * 读取指定业务日期未删除的作息例外。
     *
     * @param date 业务日期
     * @param now 本次读取使用的时刻
     * @return 作息例外，没有时返回 {@code null}
     */
    public ScheduleExceptionVO dayException(LocalDate date, Instant now);

    /**
     * 读取当前专注与休息设置。
     *
     * @return 全局专注与休息设置
     */
    public ScheduleSettingsVO focusSettings();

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
     * 找出按新业务日区间重新解析后失效的作息例外日期。
     *
     * @param from 起始业务日期，null 表示检查全部已有例外
     * @param now 本次请求的业务时刻
     * @param resolver 新配置下的业务日区间解析
     * @return 按日期排序的失效作息例外日期
     */
    public List<LocalDate> invalidExceptionDates(LocalDate from, Instant now, Function<LocalDate, Day> resolver);

    /**
     * 根据变更后的业务日期重算仍未生效的作息模板与例外切换时刻。
     *
     * @param now 日界变更请求的时刻
     */
    public void reanchorPendingSchedule(Instant now);

    /**
     * 读取作息页的长期配置。
     *
     * @return 最新保存的作息模板、当前业务日界、活动标签及设置
     */
    public SchedulePageVO page();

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
     * 按所选类别和启停条件查询活动标签，内置标签排在前面。
     *
     * @param category 活动标签类别，空值表示全部类别
     * @param includeDisabled 是否包含已停用的标签
     * @return 匹配的活动标签及总数
     */
    public ActivityTagListVO listTags(ActivityTagCategory category, boolean includeDisabled);

    /**
     * 读取按保存顺序倒序排列的作息模板历史，包含每个版本的基础格、星期覆盖与操作来源。
     *
     * @param versionId 精确模板版本，空值表示不按版本筛选
     * @param before 上一页的续页游标，空值表示从最新版本开始
     * @param limit 最大版本数
     * @return 符合过滤条件的模板历史页
     * @throws com.planloom.common.exception.BusinessException 版本标识或游标无效时
     */
    public ScheduleTemplateHistoryVO templateHistory(@Nullable String versionId, @Nullable String before, int limit);

    /**
     * 保存基础模板和星期覆盖，并记录本次保存的生效时刻。
     *
     * @param key 幂等键
     * @param version 已读取的最新模板版本，未配置为 unconfigured，空值不检查
     * @param request 本次保存的基础模板和星期覆盖
     * @return 写入或重放的 HTTP 状态与作息模板版本
     * @throws com.planloom.common.exception.BusinessException 模板版本已更新、幂等请求冲突、时段重叠或活动标签不可用时
     */
    public Replay<ScheduleTemplateVersionVO> saveTemplate(@Nullable String key, @Nullable String version,
        SaveScheduleTemplateDTO request);

    /**
     * 查询原保存请求的幂等记录。
     *
     * @param key 原幂等键
     * @param request 原保存请求
     * @return 原请求保存的版本，原请求尚未提交时为空
     * @throws com.planloom.common.exception.BusinessException 幂等键已用于其他请求时
     */
    public @Nullable Replay<ScheduleTemplateVersionVO> readTemplateResult(String key, SaveScheduleTemplateDTO request);

    /**
     * 创建类别固定的自定义活动标签，并记录字段初始值。
     *
     * @param key 幂等键
     * @param request 标签名称、类别、颜色及纳入计划设置
     * @return 写入或重放的 HTTP 状态与活动标签详情
     * @throws com.planloom.common.exception.BusinessException 名称无效、已存在同名启用标签、类别与纳入计划设置不符或幂等请求冲突时
     */
    public Replay<ActivityTagVO> createTag(@Nullable String key, CreateActivityTagDTO request);

    /**
     * 局部修改允许编辑的活动标签字段，检查所提交字段的版本冲突。
     *
     * @param id 活动标签标识
     * @param key 幂等键
     * @param request 编辑版本及待修改字段
     * @return 更新后或重放得到的活动标签详情
     * @throws com.planloom.common.exception.BusinessException 标签不存在、字段无效或锁定、名称冲突、编辑版本冲突或幂等请求冲突时
     */
    public ActivityTagVO updateTag(String id, @Nullable String key, UpdateActivityTagDTO request);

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
    public ActivityTagVO setTagEnabled(String id, @Nullable String key, VersionedActionDTO request, boolean enabled);

    /**
     * 局部修改专注、休息及深度研究建议设置，检查所提交字段的版本冲突。
     *
     * @param key 幂等键
     * @param request 编辑版本及待修改的设置
     * @return 更新后或重放得到的作息设置
     * @throws com.planloom.common.exception.BusinessException 缺少有效字段、编辑版本无效、版本冲突或幂等请求冲突时
     */
    public ScheduleSettingsVO updateSettings(@Nullable String key, UpdateScheduleSettingsDTO request);

    /**
     * 核对原作息设置请求，读回相同规划空间下的设置。
     *
     * @param key 原请求幂等键
     * @param request 原请求的字段及编辑版本
     * @return 请求已提交时返回当前设置，未提交时返回 null
     * @throws com.planloom.common.exception.BusinessException 原幂等键已用于其他请求
     */
    public ScheduleSettingsVO readSettingsResult(String key, UpdateScheduleSettingsDTO request);

    /**
     * 为当前或未来业务日期创建覆盖整日的作息例外。
     *
     * @param key 幂等键
     * @param request 目标业务日期及覆盖整日的时段
     * @return 新建或重放得到的作息例外详情
     * @throws com.planloom.common.exception.BusinessException 日期不可编辑、已有例外、时段校验失败或幂等请求冲突时
     */
    public ScheduleExceptionVO createException(@Nullable String key, CreateScheduleExceptionDTO request);

    /**
     * 整体替换当前或未来业务日期的作息例外时段。
     *
     * @param id 作息例外标识
     * @param key 幂等键
     * @param request 编辑版本及用于替换的全部时段
     * @return 更新后或重放得到的作息例外详情
     * @throws com.planloom.common.exception.BusinessException 例外不存在、日期不可编辑、编辑版本或时段校验失败、版本或幂等请求冲突时
     */
    public ScheduleExceptionVO updateException(String id, @Nullable String key, UpdateScheduleExceptionDTO request);

    /**
     * 删除当前或未来业务日期的作息例外，使该日恢复适用模板。
     *
     * @param id 作息例外标识
     * @param key 幂等键
     * @param baseVersion 删除操作的编辑版本
     * @throws com.planloom.common.exception.BusinessException 例外不存在、日期不可编辑、编辑版本或覆盖校验失败、版本或幂等请求冲突时
     */
    public void deleteException(String id, @Nullable String key, Long baseVersion);
}
