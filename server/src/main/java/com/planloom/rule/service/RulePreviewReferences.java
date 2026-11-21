package com.planloom.rule.service;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.mapper.RuleMapper.ReferencedGoal;
import com.planloom.rule.model.entity.Rule;
import com.planloom.rule.model.vo.RuleCreatePreviewVO;
import com.planloom.rule.model.vo.RuleCreatePreviewVO.CreateProposalVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO.ScopeProposalVO;
import com.planloom.rule.model.vo.RuleScopeVO;
import com.planloom.rule.model.vo.RuleScopeVO.RuleGoalVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO.DisableProposalVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO.EnableProposalVO;
import java.util.HashSet;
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

    /**
     * @param <V> 提议类型
     * @param proposal 计算后的预览
     * @param type 提议模型
     * @return 只保存引用标识的预览
     */
    public <V extends PendingChangePreviewVO> V store(V proposal, Class<V> type) {
        return type.cast(project(proposal, RulePreviewReferences::identifier));
    }

    /**
     * @param <V> 提议类型
     * @param proposals 同类待显示的预览
     * @param type 提议模型
     * @return 保留原顺序并还原当前名称的预览
     */
    public <V extends PendingChangePreviewVO> List<V> display(List<V> proposals, Class<V> type) {
        Set<Long> goalIds = new HashSet<>();
        Set<Long> ruleIds = new HashSet<>();
        proposals.forEach(proposal -> project(proposal, ref -> {
            Set<Long> ids = ref.type() == RefTargetType.RULE ? ruleIds : goalIds;
            ids.add(Long.valueOf(ref.id()));
            return ref;
        }));
        Map<Long, ReferencedGoal> current = goalIds.isEmpty() ? Map.of() : mapper.lookupGoals(List.copyOf(goalIds))
            .stream().collect(Collectors.toMap(ReferencedGoal::goalId, Function.identity()));
        List<Long> missing = goalIds.stream().filter(id -> !current.containsKey(id)).toList();
        Set<Long> deleted = missing.isEmpty() ? Set.of() : Set.copyOf(mapper.deletedGoals(missing));
        Map<Long, String> rules = ruleIds.isEmpty() ? Map.of() : mapper.findByIds(List.copyOf(ruleIds)).stream()
            .collect(Collectors.toMap(Rule::id, Rule::body));
        return proposals.stream().map(proposal -> type.cast(project(proposal, ref -> {
            if (ref.type() != RefTargetType.RULE) {
                return goal(ref, current, deleted);
            }
            String body = rules.get(Long.valueOf(ref.id()));
            if (body == null) {
                throw new IllegalStateException("未找到规则提议引用的规则");
            }
            return new PreviewRefVO(ref.type(), ref.id(), body, false);
        }))).toList();
    }

    private static PendingChangePreviewVO project(PendingChangePreviewVO proposal,
        Function<PreviewRefVO, PreviewRefVO> refs) {
        return switch (proposal) {
            case CreateProposalVO create -> {
                RuleCreatePreviewVO preview = create.ruleCreate();
                yield new CreateProposalVO(new RuleCreatePreviewVO(preview.previewBasis(), preview.body(),
                    scope(preview.scope(), refs)));
            }
            case ScopeProposalVO change -> {
                RuleScopePreviewVO preview = change.ruleScopeChange();
                yield new ScopeProposalVO(new RuleScopePreviewVO(preview.previewBasis(), refs.apply(preview.rule()),
                    scope(preview.before(), refs), scope(preview.after(), refs),
                    preview.addedGoals().stream().map(refs).toList(),
                    preview.removedGoals().stream().map(refs).toList()));
            }
            case DisableProposalVO disable -> new DisableProposalVO(status(disable.ruleDisable(), refs));
            case EnableProposalVO enable -> new EnableProposalVO(status(enable.ruleEnable(), refs));
            default -> throw new IllegalArgumentException("未知的规则预览类型");
        };
    }

    private static RuleStatusPreviewVO status(RuleStatusPreviewVO preview,
        Function<PreviewRefVO, PreviewRefVO> refs) {
        return new RuleStatusPreviewVO(preview.previewBasis(), refs.apply(preview.rule()),
            preview.fromStatus(), preview.toStatus(), scope(preview.scopeAfter(), refs));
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
