package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import java.util.List;
import org.springframework.http.HttpStatus;

/**
 * 依据旧版本修改或删除资源时发生的字段冲突。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"currentVersion", "fields", "operation"})
public record VersionConflict(long currentVersion, OperationEnum operation, List<VersionConflictField> fields) {
    public static BusinessException failure(String detail, long version, OperationEnum operation,
        List<VersionConflictField> fields) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, detail,
            problem -> problem.setVersionConflict(new VersionConflict(version, operation, fields)));
    }

    /**
     * 触发字段冲突的写入操作类别。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum OperationEnum {
        /** 编辑字段时发现版本冲突。 */
        MODIFY,
        /** 删除资源时发现版本冲突。 */
        DELETE
    }
}
