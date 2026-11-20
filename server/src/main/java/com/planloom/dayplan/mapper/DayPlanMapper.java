package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.model.entity.DayPlan;
import java.util.List;
import java.util.Set;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface DayPlanMapper extends BaseMapper<DayPlan> {
    public record Revision(long id, long draftId, int revisionNo, String aiSummary, String capacityStatus,
                    Integer capacityAllocatableMinutes, Integer capacityScheduledMinutes, long operationId,
                    String channel, String clientLabel, long createdAt) {}
    public record Item(long planItemId, long activityTagId, long startAt, long endAt,
                String lifeTitle, String aiReason) {}
    public record DraftSnapshot(long revisionId, long planItemId, long activityTagId, long startAt, long endAt,
                         String lifeTitle, String aiReason) {
        public Item item() {
            return new Item(planItemId, activityTagId, startAt, endAt, lifeTitle, aiReason);
        }
    }
    public record DraftOrigin(boolean aiGenerated, boolean webEditedBeforePublish) {}

    public default DayPlan plan(String date) {
        return selectOne(Wrappers.<DayPlan>query().eq("business_date", date));
    }

    public List<Revision> revisions(@Param("draftIds") List<Long> draftIds);
    public List<Revision> recentRevisions(@Param("draftId") long draftId);
    public DraftOrigin draftOrigin(@Param("publishedRevision") long publishedRevision);
    public List<DraftSnapshot> snapshots(@Param("draftIds") List<Long> draftIds, @Param("from") int from);
    public List<Long> draftItemIdentities(@Param("draft") long draft);
    public record ItemTitle(long id, String title) {}

    public List<ItemTitle> historicalTitles(@Param("ids") Set<Long> ids);
    public Long rejectionOperation(@Param("id") long id);

}
