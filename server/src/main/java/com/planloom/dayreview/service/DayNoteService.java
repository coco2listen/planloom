package com.planloom.dayreview.service;

import com.planloom.dayreview.model.dto.UpdateDayNoteDTO;
import com.planloom.dayreview.model.enums.DayNoteKind;
import com.planloom.dayreview.model.vo.DayNoteVO;
import com.planloom.dayreview.model.vo.DayNotesVO;
import java.time.LocalDate;

public interface DayNoteService {

    public DayNotesVO read(LocalDate date);

    public DayNotesVO search(LocalDate from, LocalDate to, DayNoteKind kind, String query);

    public DayNoteVO update(LocalDate date, UpdateDayNoteDTO change);
}
