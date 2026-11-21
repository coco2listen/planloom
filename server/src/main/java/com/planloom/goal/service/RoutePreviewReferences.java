package com.planloom.goal.service;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.RouteDeletionMapper;
import java.util.List;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/**
 * 路线类提议保存时清除已有对象的显示名称，读取时根据现存实体或删除记录重新解析。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class RoutePreviewReferences {
    private final RouteDeletionMapper mapper;
    private final ObjectMapper json;

    /**
     * @param <T> 提议预览类型
     * @param proposal 当前预览
     * @param map 访问预览引用
     * @param store 是否按存储口径输出
     * @return 仅存标识的预览或读取时重新解析的预览
     */
    public <T> T references(T proposal, BiFunction<T, UnaryOperator<PreviewRefVO>, T> map, boolean store) {
        return references(List.of(proposal), map, store).getFirst();
    }

    /**
     * @param <T> 提议预览类型
     * @param proposals 同类预览
     * @param map 访问预览引用
     * @param store 是否按存储口径输出
     * @return 与输入顺序一致的预览
     */
    public <T> List<T> references(List<T> proposals, BiFunction<T, UnaryOperator<PreviewRefVO>, T> map,
        boolean store) {
        Set<PreviewRefVO> refs = new LinkedHashSet<>();
        proposals.forEach(proposal -> map.apply(proposal, ref -> {
            refs.add(idOnly(ref));
            return ref;
        }));
        if (refs.isEmpty()) {
            return proposals;
        }
        Map<RefTargetType, List<String>> grouped = refs.stream().collect(Collectors.groupingBy(
            PreviewRefVO::type, Collectors.mapping(PreviewRefVO::id, Collectors.toList())));
        Map<String,
            PreviewRefVO> current = grouped.entrySet().stream().flatMap(
                entry -> mapper.previewReferences(entry.getKey(), json.writeValueAsString(entry.getValue())).stream())
                .collect(Collectors.toMap(RoutePreviewReferences::key, Function.identity()));
        return proposals.stream().map(proposal -> map.apply(proposal, ref -> {
            PreviewRefVO resolved = current.get(key(ref));
            boolean existing = resolved != null && (resolved.name() != null || resolved.deleted());
            if (!existing) {
                // 新增阶段尚未落库，预览应保留提议中的原始输入。
                return ref;
            }
            return store ? idOnly(ref) : resolved;
        })).toList();
    }

    private static String key(PreviewRefVO ref) {
        return ref.type() + ":" + ref.id();
    }

    private static PreviewRefVO idOnly(PreviewRefVO ref) {
        return new PreviewRefVO(ref.type(), ref.id(), null, false);
    }
}
