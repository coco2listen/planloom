import com.sun.jdi.Bootstrap;
import com.sun.jdi.VMDisconnectedException;
import com.sun.jdi.connect.Connector;
import com.sun.jdi.event.BreakpointEvent;
import com.sun.jdi.request.EventRequest;
import java.util.Map;

/** 在已受理重启的交接线程入口暂停，允许旧 JVM 继续提供 HTTP。 */
class RestartHandoffBreakpoint {
    public static void main(String[] args) throws Exception {
        var connector = Bootstrap.virtualMachineManager().attachingConnectors().stream()
            .filter(candidate -> candidate.name().equals("com.sun.jdi.SocketAttach"))
            .findFirst().orElseThrow();
        Map<String, Connector.Argument> parameters = connector.defaultArguments();
        parameters.get("hostname").setValue("127.0.0.1");
        parameters.get("port").setValue(args[0]);
        parameters.get("timeout").setValue("10000");
        var vm = connector.attach(parameters);
        try {
            var type = vm.classesByName("com.planloom.settings.service.impl.RuntimeRestart").getFirst();
            var method = type.methodsByName("restart", "(Ljava/lang/String;Ljava/lang/Process;)V").getFirst();
            var breakpoint = vm.eventRequestManager().createBreakpointRequest(method.location());
            breakpoint.addCountFilter(1);
            breakpoint.setSuspendPolicy(EventRequest.SUSPEND_EVENT_THREAD);
            breakpoint.enable();
            System.out.println("ARMED");
            System.out.flush();

            while (true) {
                var events = vm.eventQueue().remove(20000);
                if (events == null) {
                    throw new IllegalStateException("没有到达 RuntimeRestart.restart 入口");
                }
                try {
                    for (var event : events) {
                        if (event instanceof BreakpointEvent hit && hit.request() == breakpoint) {
                            System.out.println("PAUSED " + hit.thread().name() + " " + events.suspendPolicy());
                            System.out.flush();
                            System.in.read();
                            try {
                                events.resume();
                            } catch (VMDisconnectedException ignored) {
                                // 由健康回执确认恢复后旧进程是否真正交接。
                            }
                            return;
                        }
                    }
                } catch (Exception failure) {
                    events.resume();
                    throw failure;
                }
                events.resume();
            }
        } catch (VMDisconnectedException e) {
            throw new IllegalStateException("交接线程断点失去连接", e);
        } finally {
            try {
                vm.dispose();
            } catch (VMDisconnectedException ignored) {
                // 交接线程恢复后，旧 JVM 可能已退出。
            }
        }
    }
}
