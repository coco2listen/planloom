package com.planloom.dayreview.controller;

import com.planloom.common.result.Result;
import com.planloom.dayreview.model.dto.UpdateDayNoteDTO;
import com.planloom.dayreview.model.enums.DayNoteKind;
import com.planloom.dayreview.model.vo.DayReviewResponseVO.DayNoteVO;
import com.planloom.dayreview.model.vo.DayReviewResponseVO.DayNotesVO;
import com.planloom.dayreview.model.vo.DayReviewResponseVO.DayReviewVO;
import com.planloom.dayreview.service.DayReviewService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.util.MultiValueMap;
import org.springframework.validation.annotation.Validated;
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

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class DayReviewController {
    private final DayReviewService reviews;

    @GetMapping("/days/{businessDate}/review")
    public Result<DayReviewVO> getDayReview(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return Result.success(reviews.review(date));
    }

    @GetMapping("/days/{businessDate}/notes")
    public Result<DayNotesVO> readNotes(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day) {
        return Result.success(reviews.readNotes(day));
    }

    @PutMapping("/days/{businessDate}/notes")
    public Result<DayNoteVO> updateNote(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day,
        @Valid @RequestBody UpdateDayNoteDTO change) {
        return Result.success(reviews.updateNote(day, change));
    }

    @GetMapping("/day-notes")
    public Result<DayNotesVO> searchNotes(@RequestParam MultiValueMap<String, String> query) {
        return Result.success(reviews.searchNotes(date(query, "dateFrom"), date(query, "dateTo"),
            enumValue(query, "kind", DayNoteKind.class, null), scalar(query, "q")));
    }
}
