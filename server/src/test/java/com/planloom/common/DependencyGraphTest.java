package com.planloom.common;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class DependencyGraphTest {
    @Test
    void reportsPathForRelatedNodesAndClosedPathForCycle() {
        DependencyGraph<String> chain = new DependencyGraph<>(Map.of("A", List.of("B"), "B", List.of("C")));

        assertThat(chain.pathBetweenRelated("C", "A")).contains(List.of("A", "B", "C"));
        assertThat(chain.pathBetweenRelated("A", "missing")).isEmpty();
        assertThat(chain.cycle()).isEmpty();

        DependencyGraph<String> cycle =
            new DependencyGraph<>(Map.of("A", List.of("B"), "B", List.of("C"), "C", List.of("A")));
        List<String> violation = cycle.cycle().orElseThrow();
        assertThat(violation).hasSize(4);
        assertThat(violation.getFirst()).isEqualTo(violation.getLast());
        assertThat(violation.subList(0, 3)).containsExactlyInAnyOrder("A", "B", "C");
        assertThat(new DependencyGraph<>(Map.of("A", List.of("A"))).cycle()).contains(List.of("A", "A"));
    }
}
