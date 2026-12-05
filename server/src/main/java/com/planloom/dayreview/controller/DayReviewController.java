package com.planloom.dayreview.controller;

import com.planloom.common.result.Result;
import com.planloom.dayreview.model.vo.DayReviewVO;
import com.planloom.dayreview.service.DayReviewService;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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
}
