package com.planloom.settings.service.impl;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 注入持锁进程和 launchd 命令故障，核对清理与日志。
 *
 * @author silas
 * @since 2026-11-29
 */
@ExtendWith(OutputCaptureExtension.class)
class LaunchConfigurationTest {
    @Test
    void destroysFailedLockHolderEvenWhenClosingThePipeFails() throws InterruptedException {
        List<String> observed = new ArrayList<>();
        Process holder = mock(Process.class);
        when(holder.getInputStream()).thenReturn(new ByteArrayInputStream(new byte[] {'0'}));
        when(holder.getOutputStream()).thenReturn(new OutputStream() {
            @Override
            public void write(int value) {}

            @Override
            public void close() throws IOException {
                observed.add("尝试关闭锁管道");
                throw new IOException("锁管道关闭失败");
            }
        });
        when(holder.destroyForcibly()).thenAnswer(invocation -> {
            observed.add("销毁持锁进程");
            return holder;
        });
        try {
            LaunchConfiguration.awaitRuntimeLock(holder).close();
        } catch (IOException error) {
            observed.add(error.getMessage());
            for (Throwable secondary : error.getSuppressed()) {
                observed.add(secondary.getMessage());
            }
        }

        assertThat(String.join("\n", observed)).isEqualTo("""
            销毁持锁进程
            尝试关闭锁管道
            无法获取本机操作锁
            锁管道关闭失败
            """.strip());
    }

    @Test
    void logsTheTimedOutCommandAndAction(CapturedOutput output) throws InterruptedException {
        Process child = mock(Process.class);
        List<String> observed = new ArrayList<>();
        when(child.waitFor(2, TimeUnit.SECONDS)).thenAnswer(invocation -> {
            observed.add("等待秒数: " + invocation.getArgument(0));
            return false;
        });
        try {
            LaunchConfiguration.awaitCommand(child, "/bin/launchctl", "print-disabled");
        } catch (TimeoutException timeout) {
            observed.add("异常: " + timeout.getClass().getSimpleName());
        }
        String marker = "启动方式命令超时，";
        output.getAll().lines().filter(line -> line.contains(marker))
            .map(line -> line.substring(line.indexOf(marker))).forEach(observed::add);
        assertThat(String.join("\n", observed)).isEqualTo("""
            等待秒数: 2
            异常: TimeoutException
            启动方式命令超时，命令=launchctl，动作=print-disabled，限时=2秒
            """.strip());
    }
}
