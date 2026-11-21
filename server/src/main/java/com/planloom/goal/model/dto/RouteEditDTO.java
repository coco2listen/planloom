package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.springframework.http.HttpStatus;

/**
 * 类型决定唯一合法字段块的路线编辑。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = RouteEditDTO.AddPhaseDTO.class, name = "ADD_PHASE"),
    @JsonSubTypes.Type(value = RouteEditDTO.CancelPhaseDTO.class, name = "CANCEL_PHASE"),
    @JsonSubTypes.Type(value = RouteEditDTO.AddPrecedenceDTO.class, name = "ADD_PRECEDENCE"),
    @JsonSubTypes.Type(value = RouteEditDTO.RemovePrecedenceDTO.class, name = "REMOVE_PRECEDENCE"),
    @JsonSubTypes.Type(value = RouteEditDTO.ReplacePhaseExitConditionsDTO.class,
        name = "REPLACE_PHASE_EXIT_CONDITIONS"),
    @JsonSubTypes.Type(value = RouteEditDTO.ReplaceMilestoneConditionsDTO.class, name = "REPLACE_MILESTONE_CONDITIONS"),
    @JsonSubTypes.Type(value = RouteEditDTO.MoveMilestoneDTO.class, name = "MOVE_MILESTONE")
})
public sealed interface RouteEditDTO {
    /** 雪花标识的格式。 */
    String ID = "[0-9]{1,19}";

    /**
     * 为新阶段保留请求级引用名。
     *
     * @author silas
     * @since 2026-11-20
     */
    record AddPhaseDTO(@NotNull @Valid NewPhaseDTO addPhase) implements RouteEditDTO {
    }

    /**
     * 确认取消并跳过阶段。
     *
     * @author silas
     * @since 2026-11-20
     */
    record CancelPhaseDTO(@NotNull @Valid PhaseIdDTO cancelPhase) implements RouteEditDTO {
    }

    /**
     * 新增阶段先后关系。
     *
     * @author silas
     * @since 2026-11-20
     */
    record AddPrecedenceDTO(@NotNull @Valid NewPrecedenceDTO addPrecedence) implements RouteEditDTO {
    }

    /**
     * 移除阶段先后关系。
     *
     * @author silas
     * @since 2026-11-20
     */
    record RemovePrecedenceDTO(@NotNull @Valid PrecedenceIdsDTO removePrecedence) implements RouteEditDTO {
    }

    /**
     * 替换阶段退出条件。
     *
     * @author silas
     * @since 2026-11-20
     */
    record ReplacePhaseExitConditionsDTO(@NotNull @Valid PhaseConditionsDTO replacePhaseExitConditions)
        implements
            RouteEditDTO {
    }

    /**
     * 替换里程碑成果条件。
     *
     * @author silas
     * @since 2026-11-20
     */
    record ReplaceMilestoneConditionsDTO(@NotNull @Valid MilestoneConditionsDTO replaceMilestoneConditions)
        implements
            RouteEditDTO {
    }

    /**
     * 移动里程碑到其他阶段或移除阶段归属。
     *
     * @author silas
     * @since 2026-11-20
     */
    record MoveMilestoneDTO(@NotNull @Valid MoveDTO moveMilestone) implements RouteEditDTO {
    }

    /**
     * 新阶段属性。
     *
     * @author silas
     * @since 2026-11-20
     */
    @Builder
    @Jacksonized
    record NewPhaseDTO(@NotNull @Size(min = 1, max = 64) String clientRef,
        @NotNull @Size(min = 1, max = 200) String name,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
        List<@NotNull @Valid ConditionDTO> exitConditions) {
        public NewPhaseDTO {
            exitConditions = exitConditions == null ? List.of() : List.copyOf(exitConditions);
        }
    }

    /**
     * 对既有阶段的引用。
     *
     * @author silas
     * @since 2026-11-20
     */
    record PhaseIdDTO(@NotNull @Pattern(regexp = ID) String phaseId) {
    }

    /**
     * 对既有阶段或拟新增阶段的引用。
     *
     * @author silas
     * @since 2026-11-20
     */
    @Builder
    @Jacksonized
    record PhaseRefDTO(@Pattern(regexp = ID) String phaseId, @Size(min = 1, max = 64) String clientRef) {
        public PhaseRefDTO {
            if ((phaseId == null) == (clientRef == null)) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "阶段引用必须指定一种标识");
            }
        }
    }

    /**
     * 可引用拟新增阶段的一条边。
     *
     * @author silas
     * @since 2026-11-20
     */
    record NewPrecedenceDTO(@NotNull @Valid PhaseRefDTO predecessor, @NotNull @Valid PhaseRefDTO successor) {
    }

    /**
     * 用两个现有阶段标识定位的一条边。
     *
     * @author silas
     * @since 2026-11-20
     */
    record PrecedenceIdsDTO(@NotNull @Pattern(regexp = ID) String predecessorPhaseId,
        @NotNull @Pattern(regexp = ID) String successorPhaseId) {
    }

    /**
     * 阶段和其完整的新退出条件。
     *
     * @author silas
     * @since 2026-11-20
     */
    record PhaseConditionsDTO(@NotNull @Valid PhaseRefDTO phase,
        @NotNull List<@NotNull @Valid ConditionDTO> conditions) {
    }

    /**
     * 里程碑和其完整的新成果条件。
     *
     * @author silas
     * @since 2026-11-20
     */
    record MilestoneConditionsDTO(@NotNull @Pattern(regexp = ID) String milestoneId,
        @NotNull List<@NotNull @Valid ConditionDTO> conditions) {
    }

    /**
     * 里程碑和变更后的归属阶段。
     *
     * @author silas
     * @since 2026-11-20
     */
    record MoveDTO(@NotNull @Pattern(regexp = ID) String milestoneId,
        @JsonProperty(required = true) @JsonSetter(nulls = Nulls.SET) @Valid PhaseRefDTO phase) {
    }
}
