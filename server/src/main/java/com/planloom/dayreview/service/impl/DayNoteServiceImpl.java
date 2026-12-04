package com.planloom.dayreview.service.impl;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.dayreview.mapper.DayNoteMapper;
import com.planloom.dayreview.mapper.DayNoteMapper.NoteRow;
import com.planloom.dayreview.model.dto.UpdateDayNoteDTO;
import com.planloom.dayreview.model.enums.DayNoteKind;
import com.planloom.dayreview.model.vo.DayNoteVO;
import com.planloom.dayreview.model.vo.DayNotesVO;
import com.planloom.dayreview.service.DayNoteService;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 维护按业务日期定位的备注，供复盘和跨日规划读取。
 *
 * @author silas
 * @since 2026-12-03
 */
@Service
@RequiredArgsConstructor
public class DayNoteServiceImpl implements DayNoteService {
    /** 搜索正文的最大长度。 */
    private static final int MAX_QUERY_LENGTH = 200;

    /** ISO 业务日期的最大四位数年份。 */
    private static final int MAX_DATE_YEAR = 9999;

    private final DayNoteMapper notes;
    private final BusinessDayService businessDays;
    private final AuditService audit;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public DayNotesVO read(LocalDate date) {
        String label = dateLabel(date);
        return list(label, label, null, null);
    }

    @Override
    @Transactional(readOnly = true)
    public DayNotesVO search(LocalDate from, LocalDate to, DayNoteKind kind, String query) {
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
        return list(from == null ? null : from.toString(), to == null ? null : to.toString(), kind, query);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public DayNoteVO update(LocalDate date, UpdateDayNoteDTO change, boolean mcp) {
        String label = dateLabel(date);
        Instant now = clock.instant();
        boolean clear = change.content().isBlank();
        if (!clear && change.kind() != DayNoteKind.DATE_REQUIREMENT && date.isAfter(businessDays.currentDate(now))) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.DATE_NOT_OPEN, "未来业务日期只可记指定日期需求");
        }

        if (clear) {
            if (notes.clear(label, change.kind()) != 0) {
                audit.operation("updateDayNote", mcp, now);
            }
            return new DayNoteVO(date, change.kind(), null, null);
        }

        NoteRow row = new NoteRow(label, change.kind(), change.content(), now.toEpochMilli());
        if (notes.save(row) != 0) {
            audit.operation("updateDayNote", mcp, now);
            return view(row);
        }
        return view(notes.list(label, label, change.kind(), null).getFirst());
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

    private DayNotesVO list(String from, String to, DayNoteKind kind, String query) {
        List<DayNoteVO> items = notes.list(from, to, kind, query).stream().map(DayNoteServiceImpl::view).toList();
        return new DayNotesVO(items, items.size());
    }

    private static DayNoteVO view(NoteRow row) {
        return new DayNoteVO(LocalDate.parse(row.businessDate()), row.kind(), row.content(),
            Instant.ofEpochMilli(row.updatedAt()).atOffset(ZoneOffset.UTC));
    }
}
