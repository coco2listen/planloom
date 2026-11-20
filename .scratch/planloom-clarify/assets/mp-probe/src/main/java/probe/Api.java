package probe;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class Api {
    private final ItemService items;
    private final SetupService setup;
    private final RoutingDs routing;

    public Api(ItemService items, SetupService setup, RoutingDs routing) {
        this.items = items;
        this.setup = setup;
        this.routing = routing;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("ready", routing.isReady(), "lookups", routing.lookups.get());
    }

    @PostMapping("/setup")
    public Map<String, Object> setup(@RequestBody Map<String, String> body) throws Exception {
        setup.setup(body.get("path"));
        return Map.of("ready", true);
    }

    @PostMapping("/api/items")
    public Item create(@RequestBody Map<String, String> body) {
        return items.create(body.get("name"));
    }

    @GetMapping("/api/items/{id}")
    public ResponseEntity<Item> get(@PathVariable long id) {
        Item i = items.get(id);
        return i == null ? ResponseEntity.notFound().build() : ResponseEntity.ok(i);
    }

    @PutMapping("/api/items/{id}")
    public ResponseEntity<Map<String, Object>> update(@PathVariable long id, @RequestBody Item body) {
        int n = items.update(id, body.getName(), body.getVersion());
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("updated", n);
        return n == 0 ? ResponseEntity.status(HttpStatus.CONFLICT).body(r) : ResponseEntity.ok(r);
    }

    @GetMapping("/api/items")
    public Map<String, Object> page(@RequestParam long page, @RequestParam long size) {
        Page<Item> p = items.page(page, size);
        return Map.of("total", p.getTotal(), "pages", p.getPages(), "records", p.getRecords().size());
    }
}
