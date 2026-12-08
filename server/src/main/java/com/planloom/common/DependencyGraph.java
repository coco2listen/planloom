package com.planloom.common;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.jgrapht.Graph;
import org.jgrapht.GraphPath;
import org.jgrapht.alg.cycle.CycleDetector;
import org.jgrapht.alg.shortestpath.BFSShortestPath;
import org.jgrapht.graph.DefaultDirectedGraph;
import org.jgrapht.graph.DefaultEdge;
import org.jgrapht.graph.EdgeReversedGraph;
import org.jgrapht.traverse.BreadthFirstIterator;

public final class DependencyGraph<V> {
    private final Graph<V, DefaultEdge> graph = new DefaultDirectedGraph<>(DefaultEdge.class);

    public DependencyGraph(Map<V, ? extends Collection<V>> outgoing) {
        for (Map.Entry<V, ? extends Collection<V>> entry : outgoing.entrySet()) {
            V from = entry.getKey();
            graph.addVertex(from);
            for (V to : entry.getValue()) {
                graph.addVertex(to);
                graph.addEdge(from, to);
            }
        }
    }

    public Optional<List<V>> cycle() {
        for (V vertex : new CycleDetector<>(graph).findCycles()) {
            for (DefaultEdge edge : graph.outgoingEdgesOf(vertex)) {
                Optional<List<V>> path = path(graph.getEdgeTarget(edge), vertex);
                if (path.isPresent()) {
                    List<V> closed = new ArrayList<>(path.get().size() + 1);
                    closed.add(vertex);
                    closed.addAll(path.get());
                    return Optional.of(List.copyOf(closed));
                }
            }
        }
        return Optional.empty();
    }

    public Optional<List<V>> path(V from, V to) {
        if (!graph.containsVertex(from) || !graph.containsVertex(to)) {
            return Optional.empty();
        }
        GraphPath<V, DefaultEdge> path = BFSShortestPath.findPathBetween(graph, from, to);
        return Optional.ofNullable(path).map(GraphPath::getVertexList);
    }

    public List<V> ancestors(V vertex) {
        if (!graph.containsVertex(vertex)) {
            return List.of();
        }
        BreadthFirstIterator<V, DefaultEdge> traversal =
            new BreadthFirstIterator<>(new EdgeReversedGraph<>(graph), vertex);
        traversal.next();
        List<V> ancestors = new ArrayList<>();
        traversal.forEachRemaining(ancestors::add);
        return ancestors;
    }

    public Optional<List<V>> pathBetweenRelated(V first, V second) {
        return path(first, second).or(() -> path(second, first));
    }
}
