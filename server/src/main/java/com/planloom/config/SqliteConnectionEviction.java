package com.planloom.config;

import com.zaxxer.hikari.SQLExceptionOverride;
import java.sql.SQLException;

public final class SqliteConnectionEviction implements SQLExceptionOverride {
    @java.lang.Override
    public Override adjudicate(SQLException failure) {
        return "database connection closed".equals(failure.getMessage()) ? Override.MUST_EVICT
            : Override.CONTINUE_EVICT;
    }
}
