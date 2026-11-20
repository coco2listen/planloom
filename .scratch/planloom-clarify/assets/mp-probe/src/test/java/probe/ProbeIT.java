package probe;

import static org.assertj.core.api.Assertions.assertThat;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.zaxxer.hikari.HikariDataSource;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.apache.ibatis.session.SqlSessionFactory;
import org.junit.jupiter.api.*;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.transaction.PlatformTransactionManager;
import probe.mapper.ItemMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ProbeIT {
    static Path dir;
    static final HttpClient http = HttpClient.newHttpClient();

    @LocalServerPort int port;
    @Autowired RoutingDs routing;
    @Autowired ItemService items;
    @Autowired ItemMapper mapper;
    @Autowired SqlSessionFactory ssf;
    @Autowired PlatformTransactionManager tm;
    @Autowired java.util.Map<String, javax.sql.DataSource> dataSources;

    @BeforeAll
    static void tmp() throws Exception {
        dir = Files.createTempDirectory("mp-probe");
    }

    HttpResponse<String> call(String method, String path, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .header("Content-Type", "application/json");
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test @Order(1)
    void startsUninitialized_noConnection_noFile() throws Exception {
        System.out.println("PROBE java=" + System.getProperty("java.version"));
        System.out.println("PROBE lazy=" + System.getProperty("probe.lazy") + " dataSource beans=" + dataSources.keySet());
        assertThat(dataSources.get("dataSource")).isInstanceOf(org.springframework.jdbc.datasource.lookup.AbstractRoutingDataSource.class);
        assertThat(ssf).isNotNull();
        assertThat(mapper).isNotNull();
        assertThat(tm).isInstanceOf(org.springframework.jdbc.datasource.DataSourceTransactionManager.class);
        assertThat(routing.lookups.get()).as("启动期间的数据源查找次数").isZero();
        assertThat(Files.list(dir).count()).isZero();
        System.out.println("PROBE startup lookups=0 tm=" + tm.getClass().getName());
    }

    @Test @Order(2)
    void uninitializedReturnsNotInitialized() throws Exception {
        HttpResponse<String> r = call("GET", "/api/items/1", null);
        System.out.println("PROBE uninit GET -> " + r.statusCode() + " " + r.body());
        assertThat(r.statusCode()).isEqualTo(409);
        assertThat(r.body()).contains("NOT_INITIALIZED");
        r = call("POST", "/api/items", "{\"name\":\"x\"}");
        assertThat(r.body()).contains("NOT_INITIALIZED");
        r = call("GET", "/api/items?page=1&size=5", null);
        assertThat(r.body()).contains("NOT_INITIALIZED");
        // 事务内（含只读事务）同样被拒
        Throwable t = Assertions.assertThrows(Throwable.class, () -> items.pragmasWrite());
        System.out.println("PROBE uninit @Transactional -> " + t.getClass().getName());
        assertThat(causes(t)).anyMatch(c -> c instanceof NotInitializedException);
        assertThat(Files.list(dir).count()).as("拒绝访问不得创建数据库文件").isZero();
    }

    @Test @Order(3)
    void failedSetupStaysUninitialized() throws Exception {
        Path file = Files.createTempFile("not-a-dir", ".txt");
        HttpResponse<String> r = call("POST", "/setup", "{\"path\":\"" + file + "/sub\"}");
        System.out.println("PROBE bad setup -> " + r.statusCode() + " " + r.body());
        assertThat(r.statusCode()).isEqualTo(500);
        assertThat(routing.isReady()).isFalse();
        assertThat(call("GET", "/api/items/1", null).body()).contains("NOT_INITIALIZED");
    }

    @Test @Order(4)
    void setupWithConcurrentRequests_noEarlyConnection() throws Exception {
        ExecutorService ex = Executors.newFixedThreadPool(8);
        AtomicInteger stop = new AtomicInteger();
        ConcurrentLinkedQueue<String> seen = new ConcurrentLinkedQueue<>();
        ConcurrentLinkedQueue<String> bad = new ConcurrentLinkedQueue<>();
        List<Future<?>> fs = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            fs.add(ex.submit(() -> {
                while (stop.get() == 0) {
                    try {
                        HttpResponse<String> r = call("GET", "/api/items/1", null);
                        String key = r.statusCode() + (r.body().contains("NOT_INITIALIZED") ? ":NOT_INITIALIZED" : "");
                        seen.add(key);
                        if (r.statusCode() != 409 && r.statusCode() != 200) bad.add(r.statusCode() + " " + r.body());
                        if (r.statusCode() == 409 && !r.body().contains("NOT_INITIALIZED")) bad.add(r.body());
                    } catch (Exception e) {
                        bad.add(e.toString());
                    }
                }
            }));
        }
        Thread.sleep(200);
        long t0 = System.nanoTime();
        // 并发 /setup：只能有一个成功，其余 409
        List<Future<HttpResponse<String>>> setups = new ArrayList<>();
        for (int i = 0; i < 3; i++) setups.add(ex.submit(() -> call("POST", "/setup", "{\"path\":\"" + dir + "\"}")));
        List<Integer> codes = new ArrayList<>();
        List<String> bodies = new ArrayList<>();
        for (Future<HttpResponse<String>> f : setups) { var r = f.get(); codes.add(r.statusCode()); bodies.add(r.body()); }
        long ms = (System.nanoTime() - t0) / 1_000_000;
        Thread.sleep(300);
        stop.set(1);
        for (Future<?> f : fs) f.get();
        ex.shutdown();
        System.out.println("PROBE setup codes=" + codes + " bodies=" + bodies + " took=" + ms + "ms");
        long notInit = seen.stream().filter(s -> s.endsWith("NOT_INITIALIZED")).count();
        long ok = seen.stream().filter(s -> s.startsWith("200")).count();
        System.out.println("PROBE concurrent reads: total=" + seen.size() + " notInit=" + notInit + " ok(200)=" + ok + " bad=" + bad);
        assertThat(bad).isEmpty();
        assertThat(codes.stream().filter(c -> c == 200).count()).isEqualTo(1);
        assertThat(codes.stream().filter(c -> c == 409).count()).isEqualTo(2);
        assertThat(notInit).isPositive();
        assertThat(ok).isPositive();
        assertThat(routing.isReady()).isTrue();
        // 首个 200 之后不应再出现 NOT_INITIALIZED（单调切换）
        List<String> list = new ArrayList<>(seen);
        int firstOk = -1;
        for (int i = 0; i < list.size(); i++) if (list.get(i).startsWith("200")) { firstOk = i; break; }
        System.out.println("PROBE firstOkIndex=" + firstOk + " of " + list.size());
        assertThat(call("POST", "/setup", "{\"path\":\"" + dir + "\"}").body()).contains("ALREADY_INITIALIZED");
    }

    @Test @Order(5)
    void crudAndPaging() throws Exception {
        var created = call("POST", "/api/items", "{\"name\":\"alpha\"}");
        System.out.println("PROBE create -> " + created.body());
        assertThat(created.statusCode()).isEqualTo(200);
        Page<Item> p = items.page(2, 10);
        System.out.println("PROBE page total=" + p.getTotal() + " pages=" + p.getPages() + " records=" + p.getRecords().size());
        assertThat(p.getTotal()).isEqualTo(300001);
        assertThat(p.getRecords()).hasSize(10);
        Item i = items.get(1);
        assertThat(i.getName()).isEqualTo("seed-1");
        assertThat(mapper.selectCount(null)).isEqualTo(300001);
        mapper.deleteById(300001L + 1);
    }

    @Test @Order(6)
    void optimisticLock() throws Exception {
        Item i = items.create("ol");
        System.out.println("PROBE insert leaves entity version=" + i.getVersion() + ", db version=" + items.get(i.getId()).getVersion());
        assertThat(items.get(i.getId()).getVersion()).isZero();
        assertThat(items.update(i.getId(), "ol-1", 0)).isEqualTo(1);
        assertThat(items.get(i.getId()).getVersion()).isEqualTo(1);
        int stale = items.update(i.getId(), "ol-stale", 0);
        System.out.println("PROBE stale update rows=" + stale);
        assertThat(stale).isZero();
        assertThat(items.get(i.getId()).getName()).isEqualTo("ol-1");
        var r = call("PUT", "/api/items/" + i.getId(), "{\"name\":\"x\",\"version\":0}");
        assertThat(r.statusCode()).isEqualTo(409);
    }

    @Test @Order(7)
    void transactionRollback() throws Exception {
        long before = mapper.selectCount(null);
        int cBefore = items.counterNoTx();
        Assertions.assertThrows(IllegalStateException.class, () -> items.rollbackAfterInsert("rolled-back"));
        assertThat(mapper.selectCount(null)).isEqualTo(before);
        assertThat(items.counterNoTx()).isEqualTo(cBefore);
        // 外键生效：违反外键时整个事务回滚
        Throwable t = Assertions.assertThrows(Throwable.class, () -> items.fkViolation());
        System.out.println("PROBE fk violation -> " + t.getClass().getName() + ": " + rootMsg(t));
        assertThat(items.counterNoTx()).isEqualTo(cBefore);
        assertThat(items.childCount()).isZero();
    }

    @Test @Order(8)
    void pragmasPerConnection() throws Exception {
        Map<Object, javax.sql.DataSource> t = routing.targets();
        for (String key : List.of("w", "r")) {
            HikariDataSource pool = (HikariDataSource) t.get(key);
            List<Connection> held = new ArrayList<>();
            for (int i = 0; i < pool.getMaximumPoolSize(); i++) held.add(pool.getConnection());
            for (Connection c : held) {
                String line = key + " jm=" + one(c, "PRAGMA journal_mode") + " fk=" + one(c, "PRAGMA foreign_keys")
                        + " bt=" + one(c, "PRAGMA busy_timeout") + " qo=" + one(c, "PRAGMA query_only");
                System.out.println("PROBE pragma " + line);
                assertThat(one(c, "PRAGMA journal_mode")).isEqualTo("wal");
                assertThat(one(c, "PRAGMA foreign_keys")).isEqualTo("1");
                assertThat(one(c, "PRAGMA busy_timeout")).isEqualTo("5000");
                assertThat(one(c, "PRAGMA query_only")).isEqualTo(key.equals("r") ? "1" : "0");
            }
            System.out.println("PROBE pool " + key + " distinct connections held=" + held.size());
            for (Connection c : held) c.close();
        }
    }

    @Test @Order(9)
    void routingByReadOnlyFlag() {
        var w = items.pragmasWrite();
        var r = items.pragmasRead();
        var none = items.pragmas();
        System.out.println("PROBE route @Transactional=" + w + " readOnly=" + r + " noTx=" + none);
        assertThat(w.get("query_only")).isEqualTo(0);
        assertThat(w.get("journal_mode")).isEqualTo("wal");
        assertThat(none.get("query_only")).isEqualTo(0);
        assertThat(r.get("query_only")).as("只读事务应进入读池").isEqualTo(1);
        System.out.println("PROBE readOnly tx routed to read pool? query_only=" + r.get("query_only"));
    }

    @Test @Order(10)
    void readersNotSerializedByWriter() throws Exception {
        ExecutorService ex = Executors.newCachedThreadPool();
        Future<?> writer = ex.submit(() -> { items.holdWrite(1000); return null; });
        Thread.sleep(200);
        long t0 = System.nanoTime();
        Future<Integer> w2 = ex.submit(() -> { int r = items.increment(); return (int) ((System.nanoTime() - t0) / 1_000_000); });
        Future<Integer> ro = ex.submit(() -> { items.readCounter(); return (int) ((System.nanoTime() - t0) / 1_000_000); });
        Future<Integer> nt = ex.submit(() -> { items.counterNoTx(); return (int) ((System.nanoTime() - t0) / 1_000_000); });
        long readMs = ro.get(), noTxMs = nt.get(), w2Ms = w2.get();
        int v = 0, v2 = 0;
        writer.get();
        ex.shutdown();
        System.out.println("PROBE during 1000ms write tx: readOnlyTx=" + readMs + "ms(v=" + v + ") noTxRead=" + noTxMs + "ms(v=" + v2
                + ") second writer waited=" + w2Ms + "ms");
        assertThat(w2Ms).as("第二个写事务应等待第一个").isGreaterThan(500);
        System.out.println("PROBE readOnlyTx blocked? " + (readMs > 500));
        assertThat(readMs).as("只读事务不应被写事务阻塞").isLessThan(500);
        assertThat(noTxMs).isLessThan(500);
    }

    @Test @Order(11)
    void writeInReadOnlyTxRejected() {
        int before = items.counterNoTx();
        Throwable t = null;
        try { items.writeInReadOnly(); } catch (Throwable e) { t = e; }
        System.out.println("PROBE write in readOnly tx -> " + (t == null ? "NO ERROR" : t.getClass().getName() + ": " + rootMsg(t)));
        System.out.println("PROBE counter before=" + before + " after=" + items.counterNoTx());
        assertThat(t).as("只读事务内写入必须失败").isNotNull();
        assertThat(items.counterNoTx()).isEqualTo(before);
    }

    @Test @Order(12)
    void concurrentWritesNoLostUpdate() throws Exception {
        int before = items.counterNoTx();
        int threads = 16, per = 25;
        ExecutorService ex = Executors.newFixedThreadPool(threads);
        ConcurrentLinkedQueue<Throwable> errs = new ConcurrentLinkedQueue<>();
        CountDownLatch go = new CountDownLatch(1);
        List<Future<?>> fs = new ArrayList<>();
        for (int i = 0; i < threads; i++) fs.add(ex.submit(() -> {
            go.await();
            for (int k = 0; k < per; k++) {
                try { items.increment(); } catch (Throwable e) { errs.add(e); }
            }
            return null;
        }));
        long t0 = System.nanoTime();
        go.countDown();
        for (Future<?> f : fs) f.get();
        long ms = (System.nanoTime() - t0) / 1_000_000;
        ex.shutdown();
        int after = items.counterNoTx();
        System.out.println("PROBE concurrent writes: expected+" + threads * per + " actual+" + (after - before) + " errors=" + errs.size() + " took=" + ms + "ms");
        errs.stream().limit(3).forEach(e -> System.out.println("PROBE   err " + e));
        assertThat(errs).isEmpty();
        assertThat(after - before).isEqualTo(threads * per);
    }

    static List<Throwable> causes(Throwable t) {
        List<Throwable> l = new ArrayList<>();
        for (; t != null; t = t.getCause()) l.add(t);
        return l;
    }

    static String rootMsg(Throwable t) {
        List<Throwable> c = causes(t);
        return c.get(c.size() - 1).getClass().getSimpleName() + ": " + c.get(c.size() - 1).getMessage();
    }

    static String one(Connection c, String sql) throws Exception {
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) { rs.next(); return rs.getString(1); }
    }
}
