package com.planloom.rule.service;

import com.planloom.rule.model.dto.ChangeRuleScopeDTO;
import com.planloom.rule.model.dto.CreateRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDTO;
import com.planloom.rule.model.dto.UpdateRuleTextDTO;
import com.planloom.rule.model.vo.RuleListVO;
import com.planloom.rule.model.vo.RuleVO;
import com.planloom.rule.model.vo.RuleWriteOutcomeVO;
import java.time.LocalDate;
import java.util.List;

public interface RuleService {
    public RuleListVO list(LocalDate date, List<Long> goals, boolean includeDisabled);

    public RuleWriteOutcomeVO create(CreateRuleDTO input);

    public RuleVO update(long id, UpdateRuleTextDTO input);

    public RuleWriteOutcomeVO scope(long id, ChangeRuleScopeDTO input);

    public RuleWriteOutcomeVO disable(long id);

    public RuleWriteOutcomeVO enable(long id, EnableRuleDTO input);
}
