package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.model.entity.DayPlan;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.service.DayPlanItemLookupService.CurrentItem;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.util.List;
import java.util.Set;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 读取正式日计划和跨修订、版本的日计划数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DayPlanMapper extends BaseMapper<DayPlan> {
    /**
     * 批量读取每份草稿的最新修订及最新 AI 修订。
     *
     * @param draftIds JSON 数组形式的草稿标识
     * @return 按草稿与修订号排序的最新修订
     */
    public List<Revision> latestDraftRevisions(String draftIds);

    /**
     * 含操作来源与容量快照的草稿修订查询结果。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Revision(long id, long draftId, int revisionNo, String aiSummary, String capacityStatus,
        Integer capacityAllocatableMinutes, Integer capacityScheduledMinutes, long operationId,
        String channel, String clientLabel, long createdAt) {
    }

    /**
     * 用于组装草稿和计划版本的计划项快照。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Item(long planItemId, long activityTagId, long startAt, long endAt,
        String lifeTitle, String aiReason, PlanItemKind kind, Long taskId, ReviewRoundKey review) {
        public Item(long planItemId, long activityTagId, long startAt, long endAt,
            String lifeTitle, String aiReason, PlanItemKind kind, Long taskId) {
            this(planItemId, activityTagId, startAt, endAt, lifeTitle, aiReason, kind, taskId, null);
        }

        public Item(long planItemId, long activityTagId, long startAt, long endAt, String lifeTitle, String aiReason) {
            this(planItemId, activityTagId, startAt, endAt, lifeTitle, aiReason, PlanItemKind.LIFE, null);
        }
    }

    /**
     * 草稿修订或正式版本的计划项及其 AI 来源说明。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ItemSnapshot(long revisionId, long planItemId, long activityTagId, long startAt, long endAt,
        String lifeTitle, String aiReason, PlanItemKind kind, Long taskId, Long reviewSequenceId, Integer reviewRound) {
        public Item item() {
            ReviewRoundKey review = reviewSequenceId == null ? null : new ReviewRoundKey(reviewSequenceId, reviewRound);
            return new Item(planItemId, activityTagId, startAt, endAt, lifeTitle, aiReason, kind, taskId, review);
        }
    }

    /**
     * 草稿发布前是否经过 AI 生成与 Web 编辑的查询结果。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record DraftOrigin(boolean aiGenerated, boolean webEditedBeforePublish) {
    }

    /**
     * 按业务日期读取正式计划。
     *
     * @param date 目标业务日期
     * @return 对应的正式计划，不存在时为 {@code null}
     */
    public default DayPlan plan(String date) {
        return selectOne(Wrappers.<DayPlan>query().eq("business_date", date));
    }

    /**
     * 从正式计划当前快照读取执行所需的计划项信息。
     *
     * @param id 稳定计划项标识
     * @param dayPlanId 正式计划标识
     * @param versionNo 当前正式版本号
     * @return 当前计划项，不存在时为 {@code null}
     */
    public CurrentItem currentExecutionItem(@Param("id") long id, @Param("dayPlanId") long dayPlanId,
        @Param("versionNo") int versionNo);

    /**
     * 读取正式计划指定版本中引用目标序列的计划项。
     *
     * @param planId 正式计划标识
     * @param versionNo 正式计划的有效版本号
     * @param sequenceIds JSON 数组形式的序列标识
     * @return 按时段和标识排序的同轮计划项
     */
    public List<RoundPlanRow> reviewRoundItems(@Param("planId") long planId, @Param("versionNo") int versionNo,
        @Param("sequenceIds") String sequenceIds);

    /**
     * 对应计划版本快照中的复习承载记录。
     *
     * @author silas
     * @since 2026-11-21
     */
    record RoundPlanRow(long sequenceId, int round, long itemId, long startAt, long endAt) {
    }

    /**
     * 批量读取草稿修订及操作来源。
     *
     * @param draftIds 待查询的草稿标识列表，不能为空
     * @return 按修订号升序排列的修订
     */
    public List<Revision> revisions(@Param("draftIds") List<Long> draftIds);

    /**
     * 读取草稿最新修订和最近的 AI 修订，相同时只返回一次。
     *
     * @param draftId 草稿标识
     * @return 按修订号升序排列的符合条件的修订
     */
    public List<Revision> recentRevisions(@Param("draftId") long draftId);

    /**
     * 根据发布修订当时及此前的渠道计算草稿来源。
     *
     * @param publishedRevision 发布正式计划时采用的草稿修订标识
     * @return 是否包含 AI 生成及 Web 编辑的查询结果
     */
    public DraftOrigin draftOrigin(@Param("publishedRevision") long publishedRevision);

    /**
     * 批量读取指定修订号及以后的草稿计划项快照。
     *
     * @param draftIds 待查询的草稿标识列表，不能为空
     * @param from 最小修订号，包含该修订
     * @param planItemId 指定事项标识，空值时查询所有事项
     * @return 按修订号、开始时刻和计划项标识排序的快照
     */
    public List<ItemSnapshot> snapshots(@Param("draftIds") List<Long> draftIds, @Param("from") int from,
        @Param("planItemId") Long planItemId);

    /**
     * 将正式版本条目与发布时的草稿说明按稳定计划项标识关联，发布后新增的条目也会返回。
     *
     * @param versions 正式版本标识
     * @param publishedRevision 发布来源修订
     * @return 按时段起点、条目标识排序的快照
     */
    public List<ItemSnapshot> versionSnapshots(@Param("versions") Set<Long> versions,
        @Param("publishedRevision") long publishedRevision);

    /**
     * 写入 AI 未排入的任务和原因。
     *
     * @param revision 对应的 AI 修订
     * @param taskId 已验证的任务标识
     * @param reason 未安排的原因
     */
    public void insertUnscheduled(@Param("revision") long revision, @Param("taskId") long taskId,
        @Param("reason") String reason);

    /**
     * 批量读取 AI 修订中的未安排任务。
     *
     * @param revisions 修订标识列表
     * @return 按修订和任务排序的安排信息
     */
    public List<UnscheduledRow> unscheduled(@Param("revisions") Set<Long> revisions);

    /**
     * 草稿修订中未安排任务的当前显示名称及其 AI 原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record UnscheduledRow(long revisionId, String taskId, String name, String reason) {
    }

    /**
     * 查询草稿所有修订中曾出现的计划项。
     *
     * @param draft 草稿标识
     * @return 去重后的计划项标识
     */
    public List<Long> draftItemIdentities(@Param("draft") long draft);

    /**
     * 从计划版本历史中读取的计划项标题。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ItemTitle(long id, String title, Long taskId) {
    }

    /**
     * 查询各计划项最后一次出现的正式计划版本中的标题。
     *
     * @param ids 待查询的计划项标识集合，不能为空
     * @return 有正式计划版本记录的计划项及历史标题
     */
    public List<ItemTitle> historicalTitles(@Param("ids") Set<Long> ids);

    /**
     * 按稳定计划项标识查询其最后一次出现的正式计划快照中的任务。
     *
     * @param id 稳定计划项标识
     * @return 正式计划项关联的任务，没有关联时为 {@code null}
     */
    public Long historicalTaskId(long id);

    /**
     * 查找该草稿最近的 Web 拒绝操作。
     *
     * @param id 被拒绝的草稿标识
     * @return 操作标识，没有匹配操作时为 {@code null}
     */
    public Long rejectionOperation(@Param("id") long id);

}
