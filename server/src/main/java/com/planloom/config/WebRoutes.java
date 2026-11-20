package com.planloom.config;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class WebRoutes {
    @GetMapping({"/", "/setup", "/schedule", "/settings", "/day", "/day/{*path}"})
    public String application() {
        return "forward:/index.html";
    }
}
