package com.planloom.dayreview.service;

import com.planloom.dayreview.model.vo.DayReviewVO;
import java.time.LocalDate;

public interface DayReviewService {
    public DayReviewVO review(LocalDate date);
}
