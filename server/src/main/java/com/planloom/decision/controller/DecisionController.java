package com.planloom.decision.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.decision.model.dto.DecisionRequestDTO.CreateDecisionDTO;
import com.planloom.decision.model.dto.DecisionRequestDTO.UpdateDecisionDTO;
import com.planloom.decision.model.enums.DecisionEnums.DecisionStatus;
import com.planloom.decision.model.enums.DecisionEnums.LinkTargetType;
import com.planloom.decision.model.vo.DecisionResponseVO.DecisionListVO;
import com.planloom.decision.model.vo.DecisionResponseVO.DecisionVO;
import com.planloom.decision.service.DecisionService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.ResponseStatus;

@RestController
@RequestMapping("/api/decisions")
@RequiredArgsConstructor
public class DecisionController {
    private static final Pattern ID = Pattern.compile("^[0-9]{1,19}$");
    private static final String TARGET_TYPE = "targetType";
    private static final String TARGET_ID = "targetId";
    private static final String STATUS = "status";

    private final DecisionService decisions;

    @GetMapping
    public Result<DecisionListVO> listDecisions(
        @RequestParam MultiValueMap<String, String> query) {

        String rawType = scalar(query, TARGET_TYPE);
        String rawId = scalar(query, TARGET_ID);
        if ((rawType == null) != (rawId == null)) {
            throw invalid(rawType == null ? TARGET_TYPE : TARGET_ID, "关联对象的类型和标识须同时提供");
        }
        LinkTargetType type = rawType == null ? null : choice(LinkTargetType.class, rawType, TARGET_TYPE);
        Long id = rawId == null ? null : id(rawId, TARGET_ID);
        List<DecisionStatus> statuses = query.getOrDefault(STATUS, List.of()).stream()
            .map(value -> choice(DecisionStatus.class, value, STATUS)).toList();
        if (statuses.stream().distinct().count() != statuses.size()) {
            throw invalid(STATUS, "状态不能重复");
        }
        return Result.success(decisions.list(statuses, type, id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Result<DecisionVO> createDecision(
        @Valid @RequestBody CreateDecisionDTO input) {

        return Result.success(decisions.create(input));
    }

    @PatchMapping("/{decisionId}")
    public Result<DecisionVO> updateDecision(
        @PathVariable String decisionId,
        @Valid @RequestBody UpdateDecisionDTO input) {

        return Result.success(decisions.update(id(decisionId, "decisionId"), input));
    }

    private static String scalar(MultiValueMap<String, String> query, String field) {
        List<String> values = query.get(field);
        if (values != null && values.size() != 1) {
            throw invalid(field, "参数只能提供一次");
        }
        return values == null ? null : values.getFirst();
    }

    private static <T extends Enum<T>> T choice(Class<T> type, String value, String field) {
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException error) {
            throw invalid(field, "参数值无效");
        }
    }

    private static long id(String value, String field) {
        if (!ID.matcher(value).matches()) {
            throw invalid(field, "标识格式无效");
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw invalid(field, "标识超出有效范围");
        }
    }

    private static BusinessException invalid(String field, String reason) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, reason,
            problem -> problem.setFieldErrors(List.of(new FieldError(field, reason))));
    }
}
