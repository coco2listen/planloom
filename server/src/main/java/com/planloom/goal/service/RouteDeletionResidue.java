package com.planloom.goal.service;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.ResidualTextSource;
import com.planloom.goal.mapper.RouteDeletionMapper;
import com.planloom.goal.mapper.RouteDeletionMapper.TextMatch;
import com.planloom.goal.model.vo.ResidualNoticeVO;
import com.planloom.goal.model.vo.ResidualNoticeVO.ResidualTextMatchVO;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/**
 * 按当前和历史名称查找删除后仍可能显示的文字。匹配全文仅用于本次预览依据计算。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
public class RouteDeletionResidue {
    private static final int SNIPPET_CONTEXT = 36;
    private static final Comparator<TextMatch> BY_LOCATION = Comparator.comparing(TextMatch::entityType)
        .thenComparingLong(TextMatch::entityId).thenComparingLong(TextMatch::occurrenceId)
        .thenComparing(TextMatch::field);

    private final AuditService audit;
    private final RouteDeletionMapper mapper;
    private final ObjectMapper json;
    private final String revisionFields;

    public RouteDeletionResidue(AuditService audit, RouteDeletionMapper mapper, ObjectMapper json) {
        this.audit = audit;
        this.mapper = mapper;
        this.json = json;
        revisionFields = json.writeValueAsString(ResidualTextSource.revisionFields());
    }

    /**
     * @param type 删除对象类型
     * @param id 对象标识
     * @param name 当前名称
     * @param conditions 随删除清理的成果条件
     * @param proposals 随删除清理的终态提议
     * @return 展示片段和生成预览依据使用的事实
     */
    public Matches find(RefTargetType type, long id, String name, List<Long> conditions, List<Long> proposals) {
        return find(type, id, name, conditions, proposals,
            type == RefTargetType.PHASE ? List.of(id) : List.of(),
            type == RefTargetType.MILESTONE ? List.of(id) : List.of());
    }

    /**
     * @param type 删除对象类型
     * @param id 对象标识
     * @param name 当前名称
     * @param conditions 随删除清理的成果条件
     * @param proposals 随删除清理的终态提议
     * @param phases 随删除清理的阶段
     * @param milestones 随删除清理的里程碑
     * @return 展示片段和生成预览依据使用的事实
     */
    public Matches find(RefTargetType type, long id, String name, List<Long> conditions, List<Long> proposals,
        List<Long> phases, List<Long> milestones) {
        List<String> names = Stream.concat(Stream.of(name), audit.previousNames(type.name(), id).stream())
            .filter(value -> !value.isBlank()).distinct().sorted().toList();
        String terms = json.writeValueAsString(names);
        List<Long> deleted = new ArrayList<>(conditions);
        deleted.addAll(proposals);
        deleted.add(id);
        deleted.addAll(phases);
        deleted.addAll(milestones);
        Map<ResidualTextSource, String> excluded = new EnumMap<>(ResidualTextSource.class);
        excluded.put(ResidualTextSource.PHASE, phases.toString());
        excluded.put(ResidualTextSource.MILESTONE, milestones.toString());
        excluded.put(ResidualTextSource.PENDING_CHANGE, proposals.toString());
        excluded.put(ResidualTextSource.OUTCOME_CONDITION, conditions.toString());
        List<TextMatch> retained = new ArrayList<>();
        for (ResidualTextSource source : ResidualTextSource.values()) {
            retained.addAll(mapper.currentText(source, terms, excluded.get(source)));
            if (source == ResidualTextSource.PENDING_CHANGE) {
                retained.addAll(mapper.pendingRouteInputText(terms, excluded.get(source)));
            }
        }
        List<TextMatch> current = retained.stream()
            .filter(match -> !(match.entityType().equals(type.name()) && match.entityId() == id))
            .sorted(BY_LOCATION).toList();
        List<TextMatch> history = mapper.revisionText(terms, deleted.toString(), revisionFields).stream()
            .sorted(BY_LOCATION).toList();
        Set<SubjectField> shown = new HashSet<>();
        List<ResidualTextMatchVO> notices = new ArrayList<>(current.size());
        for (TextMatch match : current) {
            String typeName = "PLAN_ITEM_EXECUTION".equals(match.entityType()) ? "PLAN_ITEM" : match.entityType();
            shown.add(new SubjectField(typeName, match.entityId(), match.field(), match.content()));
            boolean versioned = match.entityId() != match.occurrenceId();
            String field = versioned ? match.field() + " · 修订 " + match.occurrenceId() : match.field();
            notices.add(new ResidualTextMatchVO(match.entityType(), Long.toString(match.entityId()), field,
                snippet(match.content(), names)));
        }
        for (TextMatch match : history) {
            String field = match.field().substring(0, match.field().lastIndexOf('.'));
            if (shown.add(new SubjectField(match.entityType(), match.entityId(), field, match.content()))) {
                notices.add(new ResidualTextMatchVO("FIELD_REVISION", Long.toString(match.occurrenceId()),
                    match.field(), snippet(match.content(), names)));
            }
        }
        return new Matches(new ResidualNoticeVO(List.copyOf(notices)), Stream.concat(current.stream(), history.stream())
            .toList());
    }

    private static String snippet(String content, List<String> names) {
        int first = content.length();
        int last = first;
        for (String name : names) {
            int position = content.indexOf(name);
            if (position >= 0 && position <= first) {
                last = position == first ? Math.max(last, position + name.length()) : position + name.length();
                first = position;
            }
        }
        int start = content.offsetByCodePoints(first, -Math.min(SNIPPET_CONTEXT, content.codePointCount(0, first)));
        int end = content.offsetByCodePoints(last,
            Math.min(SNIPPET_CONTEXT, content.codePointCount(last, content.length())));
        return (start == 0 ? "" : "…") + content.substring(start, end) + (end == content.length() ? "" : "…");
    }

    /** 对外展示的片段及未截断的预览依据。 */
    public record Matches(ResidualNoticeVO notice, List<TextMatch> facts) {
    }

    private record SubjectField(String type, long id, String field, String content) {
    }
}
