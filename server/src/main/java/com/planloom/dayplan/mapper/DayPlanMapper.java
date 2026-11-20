package com.planloom.dayplan.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface DayPlanMapper {
    record Draft(long id, String businessDate, String status, String rejectedReason,
                 Long resolvedAt, long version, long createdAt) {}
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
    record Plan(long id, String businessDate, long publishedDraftRevisionId,
                int currentVersionNo, long version, long publishedAt) {}
    record Version(long id, int versionNo, long operationId) {}
    record Current(long id, String businessDate, String lifeTitle) {}

    String DRAFT = "SELECT id, business_date, status, rejected_reason, resolved_at, version, created_at FROM draft";
    String REVISION = """
            SELECT r.id, r.revision_no, r.ai_summary, r.capacity_status, r.capacity_allocatable_minutes,
                   r.capacity_scheduled_minutes, r.operation_id, o.channel, o.client_label, r.created_at
            FROM draft_revision r JOIN operation_record o ON o.id = r.operation_id
            """;
    String PLAN = """
            SELECT id, business_date, published_draft_revision_id, current_version_no, version, published_at FROM day_plan
            """;

    @Select(DRAFT + " WHERE business_date = #{date} AND status = 'ACTIVE'")
    Draft activeDraft(String date);

    @Select(DRAFT + " WHERE id = #{id}")
    Draft draft(long id);

    @Select(DRAFT + """
             WHERE business_date = #{date} AND (#{status} IS NULL OR status = #{status})
               AND (#{before} IS NULL OR id < #{before})
             ORDER BY id DESC LIMIT #{limit}
            """)
    List<Draft> drafts(String date, String status, Long before, int limit);

    @Select("SELECT count(*) FROM draft WHERE business_date = #{date} AND (#{status} IS NULL OR status = #{status})")
    int draftCount(String date, String status);

    @Select(REVISION + " WHERE r.draft_id = #{draftId} ORDER BY r.revision_no")
    List<Revision> revisions(long draftId);

    @Select("SELECT draft_id FROM draft_revision WHERE id = #{revisionId}")
    long revisionDraft(long revisionId);

    @Select("""
            SELECT plan_item_id, activity_tag_id, start_at, end_at, life_title, ai_reason
            FROM draft_revision_item WHERE draft_revision_id = #{revision}
            ORDER BY start_at, plan_item_id
            """)
    List<Item> draftItems(long revision);

    @Select("""
            SELECT r.id AS revision_id, i.plan_item_id, i.activity_tag_id, i.start_at, i.end_at, i.life_title, i.ai_reason
            FROM draft_revision r JOIN draft_revision_item i ON i.draft_revision_id = r.id
            WHERE r.draft_id = #{draft} AND r.revision_no >= #{from}
            ORDER BY r.revision_no, i.start_at, i.plan_item_id
            """)
    List<DraftSnapshot> snapshots(long draft, int from);

    @Select("""
            SELECT DISTINCT plan_item_id FROM draft_revision_item
            WHERE draft_revision_id IN (SELECT id FROM draft_revision WHERE draft_id = #{draft})
            """)
    List<Long> draftItemIdentities(long draft);

    @Select(PLAN + " WHERE business_date = #{date}")
    Plan plan(String date);

    @Select(PLAN + " WHERE id = #{id}")
    Plan planById(long id);

    @Select("SELECT id, version_no, operation_id FROM plan_version WHERE day_plan_id = #{plan} ORDER BY version_no")
    List<Version> versions(long plan);

    @Select("""
            SELECT vi.plan_item_id, vi.activity_tag_id, vi.start_at, vi.end_at, vi.life_title, di.ai_reason
            FROM plan_version_item vi
            JOIN plan_version v ON v.id = vi.plan_version_id
            JOIN day_plan p ON p.id = v.day_plan_id
            LEFT JOIN draft_revision_item di ON di.draft_revision_id = p.published_draft_revision_id
              AND di.plan_item_id = vi.plan_item_id
            WHERE vi.plan_version_id = #{version} ORDER BY vi.start_at, vi.plan_item_id
            """)
    List<Item> planItems(long version);

    @Select("""
            SELECT i.id, i.business_date, vi.life_title FROM plan_item i
            JOIN day_plan p ON p.business_date = i.business_date
            JOIN plan_version v ON v.day_plan_id = p.id AND v.version_no = p.current_version_no
            JOIN plan_version_item vi ON vi.plan_version_id = v.id AND vi.plan_item_id = i.id
            WHERE i.id = #{id} AND vi.kind = 'LIFE'
            """)
    Current currentItem(long id);

    @Select("""
            SELECT life_title FROM plan_version_item i
            JOIN plan_version v ON v.id = i.plan_version_id
            WHERE i.plan_item_id = #{id} ORDER BY v.version_no DESC LIMIT 1
            """)
    String historicalTitle(long id);

    @Select("""
            SELECT operation_id FROM idempotency_record
            WHERE resource_type = 'DRAFT' AND resource_id = #{id} AND channel = 'WEB'
            AND operation_id IN (
              SELECT id FROM operation_record WHERE operation_type = 'REJECT_DRAFT'
            )
            ORDER BY operation_id DESC LIMIT 1
            """)
    Long rejectionOperation(long id);

    @Select("SELECT business_date FROM plan_item WHERE id = #{id}")
    String itemDate(long id);

    @Insert("INSERT INTO draft (id, business_date, created_at, updated_at) VALUES (#{id}, #{date}, #{now}, #{now})")
    void createDraft(long id, String date, long now);

    @Update("UPDATE draft SET version = version + 1, updated_at = #{now} WHERE id = #{id}")
    void advanceDraft(long id, long now);

    @Update("""
            UPDATE draft SET status = #{status}, rejected_reason = #{reason},
                resolved_at = #{now}, updated_at = #{now}, version = version + 1 WHERE id = #{id}
            """)
    void resolveDraft(long id, String status, String reason, long now);

    @Insert("""
            INSERT INTO draft_revision (
                id, draft_id, business_date, revision_no, ai_summary, capacity_status,
                capacity_allocatable_minutes, capacity_scheduled_minutes, operation_id, created_at)
            VALUES (#{id}, #{draft}, #{date}, #{number}, #{summary}, #{capacityStatus},
                    #{allocatable}, #{scheduled}, #{operation}, #{now})
            """)
    void createRevision(long id, long draft, String date, int number, String summary,
                        String capacityStatus, Integer allocatable, Integer scheduled, long operation, long now);

    @Insert("INSERT INTO plan_item (id, business_date, created_at) VALUES (#{id}, #{date}, #{now})")
    void createItem(long id, String date, long now);

    @Insert("""
            INSERT INTO draft_revision_item (
                draft_revision_id, plan_item_id, business_date, kind, activity_tag_id,
                start_at, end_at, ai_reason, life_title)
            VALUES (#{revision}, #{item.planItemId}, #{date}, 'LIFE', #{item.activityTagId},
                    #{item.startAt}, #{item.endAt}, #{item.aiReason}, #{item.lifeTitle})
            """)
    void insertDraftItem(long revision, String date, Item item);

    @Insert("""
            INSERT INTO day_plan (id, business_date, published_draft_revision_id,
                current_version_no, published_at, updated_at)
            VALUES (#{id}, #{date}, #{revision}, 1, #{now}, #{now})
            """)
    void createPlan(long id, String date, long revision, long now);

    @Update("""
            UPDATE day_plan SET version = version + 1, current_version_no = current_version_no + 1,
                updated_at = #{now} WHERE id = #{id}
            """)
    void advancePlan(long id, long now);

    @Insert("""
            INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
            VALUES (#{id}, #{plan}, #{date}, #{number}, #{operation}, #{now})
            """)
    void createVersion(long id, long plan, String date, int number, long operation, long now);

    @Insert("""
            INSERT INTO plan_version_item (
                plan_version_id, plan_item_id, business_date, kind, activity_tag_id, start_at, end_at, life_title)
            VALUES (#{version}, #{item.planItemId}, #{date}, 'LIFE', #{item.activityTagId},
                    #{item.startAt}, #{item.endAt}, #{item.lifeTitle})
            """)
    void insertPlanItem(long version, String date, Item item);
}
