package com.planloom.snapshot.service.impl;

import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayreview.model.vo.DayReviewItemVO;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.vo.DispositionVO;
import com.planloom.execution.model.vo.ExecutionNoteVO;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.snapshot.service.SnapshotContentService.Content;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.util.HtmlUtils;

/**
 * 只把快照闭合清单中的字段输出为自包含 HTML。
 *
 * @author silas
 * @since 2026-11-21
 */
final class SnapshotDocument {
    private static final Locale CHINESE = Locale.SIMPLIFIED_CHINESE;
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("M月d日", CHINESE);
    private static final DateTimeFormatter WEEKDAY = DateTimeFormatter.ofPattern("EEEE", CHINESE);
    private static final DateTimeFormatter HEADER_DATE = DateTimeFormatter.ofPattern("uuuu 年 M 月 d 日 EEEE", CHINESE);
    private static final DateTimeFormatter GENERATED = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm", CHINESE);
    private static final DateTimeFormatter CONFIRMED = DateTimeFormatter.ofPattern("M月d日 HH:mm", CHINESE);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm", CHINESE);

    private SnapshotDocument() {}

    static String render(Content content) throws IOException {
        boolean includeNotes = content.basis().getIncludeNotes();
        String tokens = css("theme.css").replaceFirst("@theme \\{", ":root {");
        StringBuilder html = new StringBuilder(20_000);
        html.append(
            """
                <!doctype html>
                <html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
                <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
                <title>日计划快照 · Planloom</title><style>
                """)
            .append(tokens).append(css("document.css")).append(
                """
                    </style></head><body><main><header class="document-header">
                    <h1><svg class="brand" aria-hidden="true" width="28" height="28" viewBox="0 0 28 28"
                      fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M7 25V9a4 4 0 0 1 4-4h4.5a7 7 0 0 1 0 14H12"
                      stroke="var(--color-brand)" stroke-width="5"/><path d="M12 12.5h3.4"
                      stroke="var(--color-brand-soft)" stroke-width="2.4"/></svg>Planloom <span>日计划快照</span></h1>
                    <span class="badge neutral offline">只读 · 离线</span>
                    <p class="generated">
                    """);
        html.append("生成于 ").append(GENERATED.format(content.generatedAt().atZone(content.zone()))).append(" (")
            .append(escape(content.zone().getId())).append(")<span class=\"separator\"></span>业务日期 ")
            .append(HEADER_DATE.format(content.today())).append("""
                </p>
                <aside><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none"
                stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path
                d="M10.3 3.9 2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4m0 4h.01"/>
                </svg><strong>只反映生成时已保存的事实，可能已过期</strong>
                <p>需要查看最新数据或修改时，在终端运行 <code>planloom start</code>，再打开 Planloom。</p></aside>
                <p class="privacy"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none"
                  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                </svg>""").append(includeNotes ? "此本地 HTML 文件可直接读取，可能含计划、备注等私人信息，请勿上传或分享。"
                : "此本地 HTML 文件可直接读取，任务和目标名称仍可能含私人信息，请勿上传或分享。")
            .append("</p></header><nav aria-label=\"日期索引\"><h2>日期索引</h2><div class=\"links\" style=\"--columns:")
            .append(Math.min(8, content.dates().size())).append("\">");
        for (DayReviewVO review : content.dates()) {
            LocalDate date = review.day().businessDate();
            html.append("<a href=\"#day-").append(date).append("\">").append(DATE.format(date)).append("<small>")
                .append(WEEKDAY.format(date)).append("</small></a>");
        }
        html.append("</div></nav><div class=\"days\">");
        for (DayReviewVO review : content.dates()) {
            renderDay(html, review, includeNotes);
        }
        return html.append("</div></main></body></html>\n").toString();
    }

    private static void renderDay(StringBuilder html, DayReviewVO review, boolean includeNotes) {
        LocalDate date = review.day().businessDate();
        ZoneId zone = ZoneId.of(review.day().zoneId());
        html.append("<section id=\"day-").append(date).append("\"><header><h2>").append(DATE.format(date))
            .append("</h2><span class=\"muted\">").append(WEEKDAY.format(date))
            .append("</span><div class=\"day-badges\">");
        if (review.formalPlan() != null) {
            html.append("<span class=\"badge info\">已发布 · 第 ").append(review.formalPlan().versionNo())
                .append(" 版</span>");
        } else {
            html.append("<span class=\"badge neutral\">未发布正式计划</span>");
        }
        if (review.confirmation() == null) {
            html.append("<span class=\"badge neutral\">复盘 · 未确认</span>");
        } else {
            html.append("<span class=\"badge success\">复盘 · 已确认</span><small>")
                .append(CONFIRMED.format(review.confirmation().firstConfirmedAt().atZoneSameInstant(zone)))
                .append("</small>");
        }
        html.append("</div></header>");
        if (review.formalPlan() == null) {
            html.append("<p class=\"empty\">该业务日没有正式计划。</p>");
        }
        for (DayReviewItemVO row : review.items()) {
            renderPlanItem(html, row.item(), zone, includeNotes);
        }
        List<UnplannedActivityVO> activities = review.unplannedActivities().stream()
            .filter(activity -> !activity.voided()).toList();
        if (!activities.isEmpty()) {
            html.append("<div class=\"unplanned\"><h3>计划外活动</h3>");
            for (UnplannedActivityVO activity : activities) {
                renderActivity(html, activity, zone, includeNotes);
            }
            html.append("</div>");
        }
        html.append("</section>");
    }

    private static void renderPlanItem(StringBuilder html, DayPlanItemVO item, ZoneId zone, boolean includeNotes) {
        PlanItemExecutionVO execution = item.execution();
        html.append("<article><div class=\"times\">").append(range(item.timeRange().startAt(), item.timeRange().endAt(),
            zone)).append("<small>").append(duration(item.plannedMinutes() * 60L)).append("</small></div>")
            .append("<div class=\"body\"><strong>").append(escape(item.title())).append("</strong>");
        if (item.task() != null && !item.task().goalPath().isEmpty()) {
            html.append("<small>").append(escape(String.join(" / ", item.task().goalPath()))).append("</small>");
        }
        if (includeNotes) {
            note(html, execution.note());
            List<String> feedback = feedback(execution.executionPosition(), execution.issue(), execution.disposition());
            for (QuickFeedbackVO itemFeedback : execution.quickFeedback()) {
                if (!itemFeedback.voided()) {
                    String description = switch (itemFeedback.kind()) {
                        case TIME_SHORT -> "时间不够";
                        case TIME_LONG -> "时间过长";
                        case NOT_NOW -> "现在不合适";
                    };
                    feedback.add("快捷反馈「" + description + "」");
                }
            }
            feedback(html, feedback);
        }
        html.append("</div><div class=\"facts\"><span class=\"state ")
            .append(execution.status().name().toLowerCase(Locale.ROOT)).append("\">").append(label(execution.status()))
            .append("</span><small>").append(execution.actualSeconds() == null ? "未记录耗时"
                : "实际 " + duration(execution.actualSeconds()));
        if (execution.estimatedProgress() != null) {
            html.append(" · 进度 ").append(execution.estimatedProgress()).append('%');
        }
        html.append("</small></div></article>");
    }

    private static void renderActivity(StringBuilder html, UnplannedActivityVO activity, ZoneId zone,
        boolean includeNotes) {
        String times = activity.segments().stream().filter(segment -> !segment.voided())
            .map(segment -> range(segment.startedAt(), segment.endedAt(), zone)).collect(Collectors.joining("<br>"));
        html.append("<article><div class=\"times\">").append(times.isEmpty() ? "未记录时段" : times);
        if (activity.actualSeconds() != null) {
            html.append("<small>").append(duration(activity.actualSeconds())).append("</small>");
        }
        html.append("</div><div class=\"body\"><strong>").append(escape(activity.name())).append("</strong><small>")
            .append(escape(activity.activityTag().name()));
        if (activity.task() != null) {
            html.append(" · 关联任务：").append(escape(activity.task().name()));
        }
        html.append("</small>");
        if (includeNotes) {
            note(html, activity.note());
            feedback(html, feedback(activity.executionPosition(), activity.issue(), activity.disposition()));
        }
        html.append("</div></article>");
    }

    private static String label(ExecutionStatus status) {
        return switch (status) {
            case NOT_STARTED -> "未开始";
            case IN_PROGRESS -> "进行中";
            case COMPLETED -> "已完成";
            case INCOMPLETE -> "未完成";
        };
    }

    private static String range(OffsetDateTime start, OffsetDateTime end, ZoneId zone) {
        ZonedDateTime localStart = start.atZoneSameInstant(zone);
        if (end == null) {
            return TIME.format(localStart) + "–进行中";
        }
        ZonedDateTime localEnd = end.atZoneSameInstant(zone);
        return TIME.format(localStart) + "–" + (localEnd.toLocalDate().isAfter(localStart.toLocalDate()) ? "次日 " : "")
            + TIME.format(localEnd);
    }

    private static String duration(long seconds) {
        long hours = seconds / 3600;
        long minutes = seconds % 3600 / 60;
        if (hours == 0) {
            return minutes == 0 && seconds > 0 ? seconds + " 秒" : minutes + " 分钟";
        }
        return hours + " 小时" + (minutes > 0 ? " " + minutes + " 分" : "");
    }

    private static void note(StringBuilder html, ExecutionNoteVO note) {
        if (note != null && !note.voided()) {
            html.append("<small class=\"saved-text\">备注：").append(escape(note.text())).append("</small>");
        }
    }

    private static List<String> feedback(String position, String issue, DispositionVO disposition) {
        List<String> values = new ArrayList<>();
        if (position != null) {
            values.add("位置「" + position + "」");
        }
        if (issue != null) {
            values.add("问题「" + issue + "」");
        }
        if (disposition != null) {
            String label = switch (disposition.kind()) {
                case CONTINUE -> "继续";
                case DEFER -> "延后";
                case PAUSE -> "暂停";
                case CANCEL -> "取消";
            };
            values.add("处置意愿「" + label + "」");
        }
        return values;
    }

    private static void feedback(StringBuilder html, List<String> lines) {
        if (!lines.isEmpty()) {
            html.append("<small class=\"saved-text\">反馈：").append(escape(String.join("；", lines))).append("</small>");
        }
    }

    private static String escape(String text) {
        return HtmlUtils.htmlEscape(text, StandardCharsets.UTF_8.name());
    }

    private static String css(String file) throws IOException {
        return new ClassPathResource("snapshot/" + file).getContentAsString(StandardCharsets.UTF_8);
    }
}
