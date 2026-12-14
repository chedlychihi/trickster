// The build of the new dashboard (developing trickster only): `npm run build` in dashboard-src/ writes app.js and app.css into
// scripts/dashboard/assets/. One classic script, no source map, LF; the same input gives the same bytes (docs/specs/new-dashboard.md, value 1).
const fs = require("node:fs");

// The first line says where the file comes from; Preact's MIT licence asks for its notice in every copy.
const header = (file) => ({
  name: "licence-header",
  generateBundle(_options, bundle) {
    const notice = fs.readFileSync(`${__dirname}/node_modules/${file}`, "utf8").replace(/\r\n/g, "\n").trim();
    for (const one of Object.values(bundle)) if (one.type === "chunk") one.code = `// Built from dashboard-src/ (npm run build there): never edited by hand. It contains ${file.split("/")[0]}:\n/*\n${notice}\n*/\n${one.code}`;
  },
});

module.exports = {
  plugins: [header("preact/LICENSE")],
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warn",
  build: {
    outDir: "../scripts/dashboard/assets",
    emptyOutDir: false,
    sourcemap: false,
    target: "es2022",
    lib: { entry: "main.jsx", name: "tricksterNew", formats: ["iife"], fileName: () => "app.js", cssFileName: "app" },
  },
};
