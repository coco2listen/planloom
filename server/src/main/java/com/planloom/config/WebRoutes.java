package com.planloom.config;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class WebRoutes {
    @GetMapping({"/", "/schedule", "/settings", "/day", "/day/{*path}", "/goals", "/goals/",
        "/goals/{goalId}", "/tasks", "/tasks/", "/tasks/{taskId}", "/rules", "/rules/", "/stats", "/stats/"})
    public String application() {
        return "forward:/index.html";
    }
}
