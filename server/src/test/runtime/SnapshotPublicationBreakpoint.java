import com.sun.jdi.Bootstrap;
import com.sun.jdi.VMDisconnectedException;
import com.sun.jdi.VirtualMachine;
import com.sun.jdi.connect.AttachingConnector;
import com.sun.jdi.connect.Connector;
import com.sun.jdi.event.Event;
import com.sun.jdi.event.EventSet;
import com.sun.jdi.event.MethodEntryEvent;
import com.sun.jdi.request.EventRequest;
import com.sun.jdi.request.MethodEntryRequest;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.Map;

/**
 * 用真实打包进程验证发布边界，在不暂停其他请求的情况下等待测试端指令。
 */
class SnapshotPublicationBreakpoint {
    public static void main(String... arguments) throws Exception {
        String method = switch (arguments[1]) {
            case "BEFORE_TRANSACTION" -> "publish";
            case "BEFORE_REPLACE" -> "replace";
            case "AFTER_REPLACE" -> "completePublication";
            case "AFTER_COMMIT" -> "status";
            default -> throw new IllegalArgumentException(arguments[1]);
        };
        AttachingConnector attach = Bootstrap.virtualMachineManager().attachingConnectors().stream()
            .filter(connector -> connector.name().equals("com.sun.jdi.SocketAttach")).findFirst().orElseThrow();
        Map<String, Connector.Argument> parameters = attach.defaultArguments();
        parameters.get("hostname").setValue("127.0.0.1");
        parameters.get("port").setValue(arguments[0]);
        parameters.get("timeout").setValue("10000");
        VirtualMachine vm = attach.attach(parameters);
        try {
            MethodEntryRequest request = vm.eventRequestManager().createMethodEntryRequest();
            request.addClassFilter("com.planloom.snapshot.service.impl.SnapshotServiceImpl");
            request.setSuspendPolicy(EventRequest.SUSPEND_EVENT_THREAD);
            request.enable();
            System.out.println("ARMED");

            BufferedReader commands = new BufferedReader(new InputStreamReader(System.in));
            while (true) {
                EventSet events = vm.eventQueue().remove(30000);
                if (events == null) {
                    throw new IllegalStateException("未到达快照发布检查点");
                }
                for (Event event : events) {
                    if (event instanceof MethodEntryEvent entered && entered.method().name().equals(method)
                        && (!method.equals("status") || entered.method().argumentTypeNames().size() == 1)) {
                        request.disable();
                        System.out.println("PAUSED");
                        if (!"next".equals(commands.readLine())) {
                            return;
                        }
                        request.enable();
                    }
                }
                events.resume();
            }
        } finally {
            try {
                vm.dispose();
            } catch (VMDisconnectedException ignored) {
                // 进程中断场景先结束目标，再释放调试器。
            }
        }
    }
}
