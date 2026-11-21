package com.planloom.rule.service;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.mapper.RuleMapper.ReferencedGoal;
import com.planloom.rule.model.vo.RuleCreatePreviewVO;
import com.planloom.rule.model.vo.RuleCreatePreviewVO.CreateProposalVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO.ScopeProposalVO;
import com.planloom.rule.model.vo.RuleScopeVO;
import com.planloom.rule.model.vo.RuleScopeVO.RuleGoalVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO.DisableProposalVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO.EnableProposalVO;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 规则提议只持久化引用标识，读取时还原当前名称或永久删除标记。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class RulePreviewReferences {
    private final RuleMapper mapper;

    public CreateProposalVO project(CreateProposalVO proposal, boolean store) {
        RuleCreatePreviewVO preview = proposal.ruleCreate();
        Function<PreviewRefVO, PreviewRefVO> goals = goals(store, preview.scope());
        return new CreateProposalVO(new RuleCreatePreviewVO(preview.previewBasis(), preview.body(),
            scope(preview.scope(), goals)));
    }

    public ScopeProposalVO project(ScopeProposalVO proposal, boolean store) {
        RuleScopePreviewVO preview = proposal.ruleScopeChange();
        Function<PreviewRefVO, PreviewRefVO> goals = goals(store, preview.before(), preview.after());
        return new ScopeProposalVO(new RuleScopePreviewVO(preview.previewBasis(), rule(preview.rule(), store),
            scope(preview.before(), goals), scope(preview.after(), goals),
            preview.addedGoals().stream().map(goals).toList(),
            preview.removedGoals().stream().map(goals).toList()));
    }

    public DisableProposalVO project(DisableProposalVO proposal, boolean store) {
        return new DisableProposalVO(status(proposal.ruleDisable(), store));
    }

    public EnableProposalVO project(EnableProposalVO proposal, boolean store) {
        return new EnableProposalVO(status(proposal.ruleEnable(), store));
    }

    private RuleStatusPreviewVO status(RuleStatusPreviewVO preview, boolean store) {
        return new RuleStatusPreviewVO(preview.previewBasis(), rule(preview.rule(), store),
            preview.fromStatus(), preview.toStatus(), scope(preview.scopeAfter(), goals(store, preview.scopeAfter())));
    }

    private PreviewRefVO rule(PreviewRefVO ref, boolean store) {
        if (store) {
            return identifier(ref);
        }
        var rule = mapper.find(Long.parseLong(ref.id()));
        if (rule == null) {
            throw new IllegalStateException("未找到规则提议引用的规则");
        }
        return new PreviewRefVO(RefTargetType.RULE, ref.id(), rule.body(), false);
    }

    private Function<PreviewRefVO, PreviewRefVO> goals(boolean store, RuleScopeVO... scopes) {
        if (store) {
            return RulePreviewReferences::identifier;
        }
        List<Long> ids = Arrays.stream(scopes).flatMap(scope -> scope.goals().stream())
            .map(goal -> Long.parseLong(goal.goal().id())).distinct().toList();
        if (ids.isEmpty()) {
            return Function.identity();
        }
        Map<Long, ReferencedGoal> current = mapper.lookupGoals(ids).stream()
            .collect(Collectors.toMap(ReferencedGoal::goalId, Function.identity()));
        List<Long> missing = ids.stream().filter(id -> !current.containsKey(id)).toList();
        Set<Long> deleted = missing.isEmpty() ? Set.of() : Set.copyOf(mapper.deletedGoals(missing));
        return ref -> goal(ref, current, deleted);
    }

    private static PreviewRefVO goal(PreviewRefVO ref, Map<Long, ReferencedGoal> current, Set<Long> deleted) {
        long id = Long.parseLong(ref.id());
        ReferencedGoal found = current.get(id);
        if (found != null) {
            return new PreviewRefVO(RefTargetType.GOAL, ref.id(), found.name(), false);
        }
        if (deleted.contains(id)) {
            return new PreviewRefVO(RefTargetType.GOAL, ref.id(), null, true);
        }
        throw new IllegalStateException("未找到规则提议引用的目标或删除记录");
    }

    private static RuleScopeVO scope(RuleScopeVO scope, Function<PreviewRefVO, PreviewRefVO> map) {
        return new RuleScopeVO(scope.goals().stream().map(goal -> new RuleGoalVO(map.apply(goal.goal()), goal.status()))
            .toList(), scope.dateFrom(), scope.dateTo(), scope.kind());
    }

    private static PreviewRefVO identifier(PreviewRefVO ref) {
        return new PreviewRefVO(ref.type(), ref.id(), null, false);
    }
}
