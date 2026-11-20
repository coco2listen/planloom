package com.planloom.common.result;

/**
 * 成功响应中用于区分操作结果的业务码。
 *
 * @author silas
 * @since 2026-11-18
 */
public enum ResultCode {
    /** 所请求的操作成功完成。 */
    SUCCESS,
    /** 写入已生成待确认变更，等待用户处理。 */
    PENDING_CHANGE_CREATED
}
