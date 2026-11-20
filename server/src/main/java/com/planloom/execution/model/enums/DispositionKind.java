package com.planloom.execution.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * 记录用户对后续工作的处置意愿。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DispositionKind {
    /**
     * 继续当前工作。
     */
    CONTINUE,
    /**
     * 延后处理。
     */
    DEFER,
    /**
     * 暂停当前工作。
     */
    PAUSE,
    /**
     * 取消后续工作。
     */
    CANCEL;

    @JsonCreator
    public static DispositionKind fromValue(String value) {
        return valueOf(value);
    }
}
