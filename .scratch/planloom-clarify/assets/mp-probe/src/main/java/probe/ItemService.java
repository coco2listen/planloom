package probe;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import probe.mapper.ItemMapper;

@Service
public class ItemService {
    private final ItemMapper mapper;

    public ItemService(ItemMapper mapper) {
        this.mapper = mapper;
    }

    public Item create(String name) {
        Item i = new Item();
        i.setName(name);
        mapper.insert(i);
        return i;
    }

    public Item get(long id) {
        return mapper.selectById(id);
    }

    /** 返回受影响行数，0 表示版本冲突。 */
    public int update(long id, String name, int version) {
        Item i = new Item();
        i.setId(id);
        i.setName(name);
        i.setVersion(version);
        return mapper.updateById(i);
    }

    public Page<Item> page(long page, long size) {
        return mapper.selectPage(new Page<>(page, size), null);
    }

    @Transactional
    public Map<String, Object> pragmasWrite() {
        return pragmas();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> pragmasRead() {
        return pragmas();
    }

    public Map<String, Object> pragmas() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("journal_mode", mapper.journalMode());
        m.put("foreign_keys", mapper.foreignKeys());
        m.put("busy_timeout", mapper.busyTimeout());
        m.put("query_only", mapper.queryOnly());
        return m;
    }

    @Transactional
    public void rollbackAfterInsert(String name) {
        create(name);
        mapper.incrementCounter();
        throw new IllegalStateException("boom");
    }

    @Transactional
    public void fkViolation() {
        mapper.incrementCounter();
        mapper.insertChild(-1L);
    }

    @Transactional
    public int increment() {
        int before = mapper.counter();
        mapper.incrementCounter();
        return before;
    }

    @Transactional
    public void holdWrite(long ms) throws InterruptedException {
        mapper.incrementCounter();
        Thread.sleep(ms);
    }

    @Transactional(readOnly = true)
    public int readCounter() {
        return mapper.counter();
    }

    @Transactional(readOnly = true)
    public void writeInReadOnly() {
        mapper.incrementCounter();
    }

    public int counterNoTx() {
        return mapper.counter();
    }

    public long childCount() {
        return mapper.childCount();
    }
}
