package com.planloom.dayplan.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.dayplan.service.BreakTimerService;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.SequencedMap;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 用 macOS 系统音响铃，并在当前服务进程内合并重复请求。
 *
 * @author silas
 * @since 2026-12-02
 */
@Service
@Slf4j
public class BreakTimerServiceImpl implements BreakTimerService {
    /** 系统自带的一次性提示音。 */
    private static final String CHIME_FILE = "/System/Library/Sounds/Glass.aiff";
    /** 包含调用开销的最长播放时间。 */
    private static final long PLAY_TIMEOUT_SECONDS = 4;
    /** 最多保留的近期请求结果数。 */
    private static final int RECENT_OUTCOMES = 128;

    private final SequencedMap<String, Boolean> outcomes = new LinkedHashMap<>();

    @Override
    public void playChime(String key) {
        boolean played = key == null ? playSystemSound() : playLegacyChime(key);
        if (!played) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "无法播放休息结束提示音");
        }
    }

    private boolean playLegacyChime(String key) {
        synchronized (outcomes) {
            // 把播放和记下结果放在同一个锁内，避免并发重放或播放中断后再响一声。
            Boolean previous = outcomes.get(key);
            boolean played = previous == null ? playSystemSound() : previous;
            if (previous == null) {
                outcomes.put(key, played);
                if (outcomes.size() > RECENT_OUTCOMES) {
                    outcomes.pollFirstEntry();
                }
            }
            return played;
        }
    }

    private boolean playSystemSound() {
        Process process = null;
        try {
            process = new ProcessBuilder("/usr/bin/afplay", CHIME_FILE)
                .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start();
            if (process.waitFor(PLAY_TIMEOUT_SECONDS, TimeUnit.SECONDS) && process.exitValue() == 0) {
                return true;
            }
            log.warn("macOS 休息结束提示音播放失败或超时");
        } catch (IOException error) {
            log.warn("无法启动 macOS 休息结束提示音", error);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } finally {
            if (process != null && process.isAlive()) {
                process.destroyForcibly();
            }
        }
        return false;
    }
}
