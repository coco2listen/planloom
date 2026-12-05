package com.planloom.stats.service;

import com.planloom.stats.model.dto.StatsQueryDTO;
import com.planloom.stats.model.vo.StatsVO;

public interface StatsService {
    public StatsVO stats(StatsQueryDTO query);
}
