import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command, mode }) => {
  const publicDemo = command === "build" && mode === "public-demo";
  return {
    plugins: [react()],
    define: {
      "import.meta.env.PUBLIC_DEMO": publicDemo,
      // Never enable the dev adapter via environment variables during a build.
      ...(command === "build" && { "import.meta.env.VITE_USE_MOCKS": "false" }),
    },
    ...(publicDemo && {
      envDir: false,
      envPrefix: [],
      base: "./",
      build: { outDir: "dist-demo" },
    }),
  };
});
