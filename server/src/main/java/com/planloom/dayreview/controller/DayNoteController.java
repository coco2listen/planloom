package com.planloom.dayreview.controller;

import com.planloom.common.result.Result;
import com.planloom.dayreview.model.dto.UpdateDayNoteDTO;
import com.planloom.dayreview.model.enums.DayNoteKind;
import com.planloom.dayreview.model.vo.DayNoteVO;
import com.planloom.dayreview.model.vo.DayNotesVO;
import com.planloom.dayreview.service.DayNoteService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.ListQueryParameters.date;
import static com.planloom.common.web.ListQueryParameters.enumValue;
import static com.planloom.common.web.ListQueryParameters.scalar;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class DayNoteController {
    private final DayNoteService notes;

    @GetMapping("/days/{businessDate}/notes")
    public Result<DayNotesVO> read(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day) {

        return Result.success(notes.read(day));
    }

    @PutMapping("/days/{businessDate}/notes")
    public Result<DayNoteVO> update(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day,
        @Valid @RequestBody UpdateDayNoteDTO change) {

        return Result.success(notes.update(day, change));
    }

    @GetMapping("/day-notes")
    public Result<DayNotesVO> search(@RequestParam MultiValueMap<String, String> query) {

        return Result.success(notes.search(date(query, "dateFrom"), date(query, "dateTo"),
            enumValue(query, "kind", DayNoteKind.class, null), scalar(query, "q")));
    }
}
