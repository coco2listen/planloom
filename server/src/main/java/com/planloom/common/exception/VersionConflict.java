package com.planloom.common.exception;

import java.util.List;

/** 依据旧版本修改或删除资源时发生的字段冲突。 */
public record VersionConflict(long currentVersion, OperationEnum operation, List<VersionConflictField> fields) {
    public enum OperationEnum {
        MODIFY,
        DELETE
    }
}
