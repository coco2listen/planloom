package com.planloom.rule.service;

import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import com.planloom.pendingchange.service.PendingChangeExecutor;
import com.planloom.pendingchange.service.PendingChangeExecutor.Prepared;
import com.planloom.rule.model.vo.RuleCreatePreviewVO.CreateProposalVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO.ScopeProposalVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO.DisableProposalVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO.EnableProposalVO;
import com.planloom.rule.service.RuleCoreService.Create;
import com.planloom.rule.service.RuleCoreService.Disable;
import com.planloom.rule.service.RuleCoreService.Enable;
import com.planloom.rule.service.RuleCoreService.Scope;
import java.time.Instant;
import java.util.function.BiFunction;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 注册规则的四种待确认变更，重用直接操作的影响计算与实际写入。
 *
 * @author silas
 * @since 2026-11-20
 */
@Configuration(proxyBeanMethods = false)
public class RulePendingExecutors {
    @Bean
    PendingChangeExecutor<Create, CreateProposalVO> createRuleExecutor(RuleCoreService core,
        RulePreviewReferences refs) {
        return new Executor<>(PendingChangeType.RULE_CREATE, Create.class, CreateProposalVO.class,
            (id, payload, now) -> core.prepareCreate(payload, now), refs::project);
    }

    @Bean
    PendingChangeExecutor<Scope, ScopeProposalVO> ruleScopeExecutor(RuleCoreService core, RulePreviewReferences refs) {
        return new Executor<>(PendingChangeType.RULE_SCOPE_CHANGE, Scope.class, ScopeProposalVO.class,
            core::prepareScope, refs::project);
    }

    @Bean
    PendingChangeExecutor<Disable, DisableProposalVO> disableRuleExecutor(RuleCoreService core,
        RulePreviewReferences refs) {
        return new Executor<>(PendingChangeType.RULE_DISABLE, Disable.class, DisableProposalVO.class,
            (id, payload, now) -> core.prepareDisable(id, now), refs::project);
    }

    @Bean
    PendingChangeExecutor<Enable, EnableProposalVO> enableRuleExecutor(RuleCoreService core,
        RulePreviewReferences refs) {
        return new Executor<>(PendingChangeType.RULE_ENABLE, Enable.class, EnableProposalVO.class, core::prepareEnable,
            refs::project);
    }

    private record Executor<P, V extends PendingChangePreviewVO>(PendingChangeType type, Class<P> payloadType,
        Class<V> previewType, Preparation<P, V> preparation,
        BiFunction<V, Boolean, V> references) implements PendingChangeExecutor<P, V> {
        @Override
        public Prepared<V> prepare(Long targetId, P payload, Instant now) {
            return preparation.prepare(targetId, payload, now);
        }

        @Override
        public V store(V preview) {
            return references.apply(preview, true);
        }

        @Override
        public V display(V stored) {
            return references.apply(stored, false);
        }
    }

    @FunctionalInterface
    private interface Preparation<P, V extends PendingChangePreviewVO> {
        /**
         * 由规则核心计算预览和执行方案。
         *
         * @param id 规则标识
         * @param payload 已验证的提交参数
         * @param now 本次操作时刻
         * @return 预览和执行方案
         */
        Prepared<V> prepare(Long id, P payload, Instant now);
    }
}
