package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.model.entity.DayPlan;
import com.planloom.dayplan.model.entity.PlanVersionItem;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.model.enums.PlanWorkIntent;
import com.planloom.dayplan.model.vo.DelayedRestVO;
import com.planloom.dayplan.service.DayPlanItemLookupService.CurrentItem;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 读取正式日计划和各版本的日计划数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DayPlanMapper extends BaseMapper<DayPlan> {
    /**
     * 用于组装正式计划版本的计划项快照。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Item(long planItemId, long activityTagId, long startAt, long endAt,
        String lifeTitle, String aiReason, PlanItemKind kind, Long taskId, ReviewRoundKey review,
        PlanWorkIntent workIntent, DelayedRestVO delayedRest, LocalDate reviewDueDate) {
        public Item withWorkArrangement(PlanWorkIntent intent, DelayedRestVO rest) {
            return new Item(planItemId, activityTagId, startAt, endAt, lifeTitle, aiReason, kind, taskId, review,
                intent, rest, reviewDueDate);
        }

        /**
         * 比对计划变更时排除单独保存的复习到期日。
         *
         * @return 仅含计划安排及工作投入字段的快照
         */
        public Item plannedContent() {
            return reviewDueDate == null ? this
                : new Item(planItemId, activityTagId, startAt, endAt, lifeTitle, aiReason, kind, taskId, review,
                    workIntent, delayedRest, null);
        }
    }

    /**
     * 正式版本的计划项及其 AI 来源说明。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ItemSnapshot(long versionId, long planItemId, long activityTagId, long startAt, long endAt,
        String lifeTitle, String aiReason, PlanItemKind kind, Long taskId, Long reviewSequenceId, Integer reviewRound,
        PlanWorkIntent workIntent, Integer restDelayMinutes, Integer delayedRestMinutes, String reviewDueDate) {
        public static ItemSnapshot from(PlanVersionItem row) {
            return new ItemSnapshot(row.getPlanVersionId(), row.getPlanItemId(), row.getActivityTagId(),
                row.getStartAt(), row.getEndAt(), row.getLifeTitle(), row.getAiReason(),
                PlanItemKind.valueOf(row.getKind()), row.getTaskId(), row.getReviewSequenceId(), row.getReviewRound(),
                row.getWorkIntent(), row.getRestDelayMinutes(), row.getDelayedRestMinutes(), row.getReviewDueDate());
        }

        public Item item() {
            ReviewRoundKey review = reviewSequenceId == null ? null : new ReviewRoundKey(reviewSequenceId, reviewRound);
            DelayedRestVO rest =
                restDelayMinutes == null ? null : new DelayedRestVO(restDelayMinutes, delayedRestMinutes);
            return new Item(planItemId, activityTagId, startAt, endAt, lifeTitle, aiReason, kind, taskId, review,
                workIntent, rest, reviewDueDate == null ? null : LocalDate.parse(reviewDueDate));
        }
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
     * 读取正式版本的计划项快照及其安排理由。
     *
     * @param versions 正式版本标识
     * @return 按时段起点、条目标识排序的快照
     */
    public List<ItemSnapshot> versionSnapshots(@Param("versions") Set<Long> versions);

    /**
     * 查询其他业务日截至指定日期的当前正式版本，供实际时段交叠查询使用。
     *
     * @param date 排除的业务日期
     * @param latest 可能与目标窗口交叠的最晚起始业务日期
     * @return 当前版本标识，按业务日期排序
     */
    public List<Long> currentVersionIds(@Param("date") String date, @Param("latest") String latest);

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
}
