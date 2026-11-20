import com.sun.jdi.Bootstrap;
import com.sun.jdi.ObjectReference;
import com.sun.jdi.StringReference;
import com.sun.jdi.event.MethodEntryEvent;
import com.sun.jdi.request.EventRequest;

class SetupCrashBreakpoint {
    public static void main(String... arguments) throws Exception {
        String type = arguments[1].equals("MIGRATION")
                ? "org.flywaydb.core.internal.sqlscript.DefaultSqlScriptExecutor"
                : "com.planloom.setup.service.impl.WorkspaceDatabase";
        var attach = Bootstrap.virtualMachineManager().attachingConnectors().stream()
                .filter(connector -> connector.name().equals("com.sun.jdi.SocketAttach")).findFirst().orElseThrow();
        var parameters = attach.defaultArguments();
        parameters.get("hostname").setValue("127.0.0.1");
        parameters.get("port").setValue(arguments[0]);
        parameters.get("timeout").setValue("10000");
        var vm = attach.attach(parameters);
        var request = vm.eventRequestManager().createMethodEntryRequest();
        request.addClassFilter(type);
        request.setSuspendPolicy(arguments[1].equals("CONCURRENT")
                ? EventRequest.SUSPEND_EVENT_THREAD : EventRequest.SUSPEND_ALL);
        request.enable();
        System.out.println("ARMED");
        System.out.flush();

        while (true) {
            var events = vm.eventQueue().remove(30000);
            if (events == null) {
                vm.dispose();
                throw new IllegalStateException("No requested setup checkpoint");
            }
            for (var event : events) {
                if (!(event instanceof MethodEntryEvent entered)) {
                    continue;
                }
                String method = entered.method().name();
                boolean checkpoint;
                if (arguments[1].equals("MIGRATION")) {
                    checkpoint = false;
                    if (method.equals("executeStatement")) {
                        var statement = (ObjectReference) entered.thread().frame(0).getArgumentValues().get(2);
                        var field = statement.referenceType().fieldByName("sql");
                        if (field != null && statement.getValue(field) instanceof StringReference sql) {
                            checkpoint = sql.value().contains("CREATE TABLE field_revision");
                        }
                    }
                } else {
                    checkpoint = method.equals(arguments[1].equals("CONCURRENT") ? "migrate" : "activate");
                }
                if (checkpoint) {
                    System.out.println("PAUSED " + arguments[1]);
                    System.out.flush();
                    System.in.read();
                    if (arguments[1].equals("CONCURRENT")) {
                        vm.dispose();
                    }
                    return;
                }
            }
            events.resume();
        }
    }
}
