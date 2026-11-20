package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.model.entity.DayPlan;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface DayPlanMapper extends BaseMapper<DayPlan> {
    record Revision(long id, int revisionNo, String aiSummary, String capacityStatus,
                    Integer capacityAllocatableMinutes, Integer capacityScheduledMinutes, long operationId,
                    String channel, String clientLabel, long createdAt) {}
    record Item(long planItemId, long activityTagId, long startAt, long endAt,
                String lifeTitle, String aiReason) {}
    record DraftSnapshot(long revisionId, long planItemId, long activityTagId, long startAt, long endAt,
                         String lifeTitle, String aiReason) {
        public Item item() {
            return new Item(planItemId, activityTagId, startAt, endAt, lifeTitle, aiReason);
        }
    }
    record Current(long id, String businessDate, String lifeTitle) {}

    default DayPlan plan(String date) {
        return selectOne(Wrappers.lambdaQuery(DayPlan.class).eq(DayPlan::getBusinessDate, date));
    }

    default void advance(long id, long now) {
        update(Wrappers.lambdaUpdate(DayPlan.class).eq(DayPlan::getId, id)
                .setIncrBy(DayPlan::getVersion, 1).setIncrBy(DayPlan::getCurrentVersionNo, 1)
                .set(DayPlan::getUpdatedAt, now));
    }

    List<Revision> revisions(@Param("draftId") long draftId);
    List<Item> draftItems(@Param("revision") long revision);
    List<DraftSnapshot> snapshots(@Param("draft") long draft, @Param("from") int from);
    List<Long> draftItemIdentities(@Param("draft") long draft);
    List<Item> planItems(@Param("version") long version);
    Current currentItem(@Param("id") long id);
    String historicalTitle(@Param("id") long id);
    Long rejectionOperation(@Param("id") long id);

    // 快照条目使用复合主键，由明确的追加语句写入。
    void insertDraftItem(@Param("revision") long revision, @Param("date") String date, @Param("item") Item item);
    void insertPlanItem(@Param("version") long version, @Param("date") String date, @Param("item") Item item);
}
