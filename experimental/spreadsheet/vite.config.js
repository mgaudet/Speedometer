import { defineConfig } from "vite";

// Relative base so the built dist/ runs from file:// and from the Speedometer
// static server without any absolute paths or network access.
export default defineConfig({
    base: "./",
    build: {
        target: "es2022",
        modulePreload: { polyfill: false },
        assetsInlineLimit: 0,
    },
});
