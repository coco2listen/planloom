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
import java.util.Map;

/**
 * 在业务设置读取前暂停测试请求，以复核请求级时间采样。
 *
 * @author silas
 * @since 2026-11-20
 */
class ClockSampleBreakpoint {
    public static void main(String... arguments) throws Exception {
        AttachingConnector attach = Bootstrap.virtualMachineManager().attachingConnectors().stream()
                .filter(connector -> connector.name().equals("com.sun.jdi.SocketAttach")).findFirst().orElseThrow();
        Map<String, Connector.Argument> parameters = attach.defaultArguments();
        parameters.get("hostname").setValue("127.0.0.1");
        parameters.get("port").setValue(arguments[0]);
        parameters.get("timeout").setValue("10000");
        VirtualMachine vm = attach.attach(parameters);
        MethodEntryRequest request = vm.eventRequestManager().createMethodEntryRequest();
        request.addClassFilter("com.planloom.settings.service.impl.BusinessDaySettingsServiceImpl");
        request.setSuspendPolicy(EventRequest.SUSPEND_EVENT_THREAD);
        request.enable();
        System.out.println("ARMED");
        System.out.flush();

        while (true) {
            EventSet events = vm.eventQueue().remove(30000);
            if (events == null) {
                vm.dispose();
                throw new IllegalStateException("No requested clock checkpoint");
            }
            for (Event event : events) {
                if (!(event instanceof MethodEntryEvent entered)) {
                    continue;
                }
                if (entered.method().name().equals("read") && entered.method().signature().startsWith("(Z)")) {
                    System.out.println("PAUSED CLOCK");
                    System.out.flush();
                    System.in.read();
                    try {
                        vm.dispose();
                    } catch (VMDisconnectedException ignored) {
                        // 测试进程已停止。
                    }
                    return;
                }
            }
            events.resume();
        }
    }

}
