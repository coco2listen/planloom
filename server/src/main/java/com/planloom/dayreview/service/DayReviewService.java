package com.planloom.dayreview.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DayPlanVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.dayreview.mapper.DayNoteMapper;
import com.planloom.dayreview.mapper.DayNoteMapper.NoteRow;
import com.planloom.dayreview.mapper.DayReviewMapper;
import com.planloom.dayreview.mapper.DayReviewMapper.ReviewRow;
import com.planloom.dayreview.model.dto.UpdateDayNoteDTO;
import com.planloom.dayreview.model.enums.DayNoteKind;
import com.planloom.dayreview.model.vo.DayReviewResponseVO.DayNoteVO;
import com.planloom.dayreview.model.vo.DayReviewResponseVO.DayNotesVO;
import com.planloom.dayreview.model.vo.DayReviewResponseVO.DayReviewItemVO;
import com.planloom.dayreview.model.vo.DayReviewResponseVO.DayReviewSummaryVO;
import com.planloom.dayreview.model.vo.DayReviewResponseVO.DayReviewVO;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentState;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionSegmentVO;
import com.planloom.settings.model.enums.SettingsEnums.DayAction;
import com.planloom.settings.model.enums.SettingsEnums.DayRelation;
import com.planloom.settings.model.vo.SettingsResponseVO.BusinessDayVO;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DayReviewService {
    private static final int MAX_QUERY_LENGTH = 200;
    private static final int MAX_DATE_YEAR = 9999;

    private final DayPlanService plans;
    private final DayReviewMapper reviews;
    private final DayNoteMapper notes;
    private final BusinessDayService businessDays;
    private final Clock clock;

    public DayReviewVO review(LocalDate date) {
        DayPlanVO plan = plans.readForReview(date, clock.instant());
        List<DayNoteVO> dayNotes = readNotes(date).items();
        if (plan.day().relation() == DayRelation.FUTURE) {
            return new DayReviewVO(dayView(plan.day()), null,
                new DayReviewSummaryVO(null, 0, 0, 0, null, 0, 0, 0, null),
                List.of(), List.of(), null, List.of(), dayNotes);
        }
        List<ReviewRow> rows = reviews.review(date.toString(), plan.formalPlan() != null);
        ReviewRow totals = rows.getFirst();
        List<ExecutionSegmentVO> owned = Stream.concat(
            plan.items().stream().flatMap(item -> item.execution().segments().stream()),
            plan.unplannedActivities().stream().flatMap(activity -> activity.segments().stream())).toList();
        Stream<ExecutionSegmentVO> additional = rows.stream().filter(row -> row.segmentId() != null)
            .map(row -> segment(date, row));
        List<ExecutionSegmentVO> segments = Stream.concat(
            owned.stream().filter(segment -> segment.businessDate().equals(date)), additional)
            .sorted(Comparator.comparing(ExecutionSegmentVO::startedAt)
                .thenComparingLong(segment -> Long.parseLong(segment.segmentId())))
            .toList();
        ExecutionSegmentVO timer = Stream.concat(segments.stream(), owned.stream())
            .filter(s -> !s.voided() && s.state() == SegmentState.RUNNING).findFirst().orElse(null);
        DayReviewSummaryVO summary = new DayReviewSummaryVO(totals.plannedMinutes(), totals.plannedSeconds(),
            totals.unplannedSeconds(), totals.totalSeconds(), totals.reviewSeconds(), totals.itemsWithRecords(),
            totals.unplannedActivityCount(), totals.unfinishedCount(), offset(totals.unfinishedSince()));
        List<DayReviewItemVO> items = plan.items().stream().map(item -> new DayReviewItemVO(item,
            item.execution().actualSeconds() == null ? null
                : item.execution().actualSeconds() - item.plannedMinutes() * 60L))
            .toList();
        return new DayReviewVO(dayView(plan.day()), plan.formalPlan(), summary, items,
            plan.unplannedActivities(), timer, segments, dayNotes);
    }

    public DayNotesVO readNotes(LocalDate date) {
        String label = dateLabel(date);
        return listNotes(label, label, null, null);
    }

    public DayNotesVO searchNotes(LocalDate from, LocalDate to, DayNoteKind kind, String query) {
        if (from == null && to == null && query == null) {
            throw invalid("请提供日期范围或搜索文本");
        }
        if (query != null && query.isBlank()) {
            throw invalid("请输入有效的搜索文本");
        }
        if (query != null && query.length() > MAX_QUERY_LENGTH) {
            throw invalid("搜索文本过长");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw invalid("起始日期不能晚于结束日期");
        }
        return listNotes(from == null ? null : from.toString(), to == null ? null : to.toString(), kind, query);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public DayNoteVO updateNote(LocalDate date, UpdateDayNoteDTO change) {
        String label = dateLabel(date);
        Instant now = clock.instant();
        boolean clear = change.content().isBlank();
        if (!clear && change.kind() != DayNoteKind.DATE_REQUIREMENT && date.isAfter(businessDays.currentDate(now))) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.DATE_NOT_OPEN, "未来业务日期只可记指定日期需求");
        }
        if (clear) {
            notes.clear(label, change.kind());
            return new DayNoteVO(date, change.kind(), null, null);
        }
        NoteRow row = new NoteRow(label, change.kind(), change.content(), now.toEpochMilli());
        return noteView(notes.save(row) != 0 ? row : notes.list(label, label, change.kind(), null).getFirst());
    }

    private DayNotesVO listNotes(String from, String to, DayNoteKind kind, String query) {
        List<DayNoteVO> items = notes.list(from, to, kind, query).stream().map(DayReviewService::noteView).toList();
        return new DayNotesVO(items, items.size());
    }

    private static DayNoteVO noteView(NoteRow row) {
        return new DayNoteVO(LocalDate.parse(row.businessDate()), row.kind(), row.content(),
            Instant.ofEpochMilli(row.updatedAt()).atOffset(ZoneOffset.UTC));
    }

    private static String dateLabel(LocalDate date) {
        if (date.getYear() < 0 || date.getYear() > MAX_DATE_YEAR) {
            throw invalid("请输入有效的业务日期");
        }
        return date.toString();
    }

    private static BusinessException invalid(String message) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, message);
    }

    private static ExecutionSegmentVO segment(LocalDate date, ReviewRow row) {
        LocalDate ownerDate = LocalDate.parse(row.ownerDate());
        return new ExecutionSegmentVO(date, date.equals(ownerDate) ? null : ownerDate, offset(row.endedAt()),
            Long.toString(row.ownerId()), row.ownerName(),
            row.planned() ? SegmentOwnerType.PLAN_ITEM : SegmentOwnerType.UNPLANNED_ACTIVITY,
            Long.toString(row.segmentId()), offset(row.startedAt()),
            row.endedAt() == null ? SegmentState.RUNNING : SegmentState.ENDED, 0L, row.voidSource(),
            row.voidSource() != null);
    }

    private static OffsetDateTime offset(Long millis) {
        return millis == null ? null : Instant.ofEpochMilli(millis).atOffset(ZoneOffset.UTC);
    }

    private static BusinessDayVO dayView(BusinessDayVO day) {
        return new BusinessDayVO(
            day.allowedActions().stream().filter(action -> action != DayAction.CREATE_PLAN_ITEM).toList(),
            day.blockedActions().stream().filter(action -> action.action() != DayAction.CREATE_PLAN_ITEM).toList(),
            day.businessDate(), day.endAt(), day.planLayerFrozen(), day.relation(), day.scheduleConfigured(),
            day.startAt(), day.zoneId());
    }
}
