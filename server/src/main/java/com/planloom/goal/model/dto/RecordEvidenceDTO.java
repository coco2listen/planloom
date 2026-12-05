package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record RecordEvidenceDTO(
    @NotBlank @Size(max = 4000) String content,
    @JsonSetter(nulls = Nulls.FAIL) @Size(max = 2000) String linkUrl,
    @JsonSetter(nulls = Nulls.FAIL) @Size(max = 2000) String localPath,
    @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "[0-9]{1,19}") String taskId) {
}
