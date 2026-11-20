package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import java.util.List;

/** 依据旧版本修改或删除资源时发生的字段冲突。 */
@JsonPropertyOrder({"currentVersion", "fields", "operation"})
public record VersionConflict(long currentVersion, OperationEnum operation, List<VersionConflictField> fields) {
    public enum OperationEnum {
        MODIFY,
        DELETE
    }
}
