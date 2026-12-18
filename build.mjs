import { build } from "esbuild";
import { readFileSync } from "fs";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

// Collapse whitespace inside lit css`` / html`` templates (esbuild leaves template literals as they are).
const minifyTemplates = {
  name: "minify-lit-templates",
  setup(b) {
    b.onLoad({ filter: /src\/.*\.ts$/ }, async (args) => {
      let src = readFileSync(args.path, "utf8");
      src = src.replace(/\b(css|html)`([\s\S]*?)`/g, (m, tag, body) => {
        let out = body.replace(/\s*\n\s*/g, tag === "css" ? "" : " ").replace(/[ \t]{2,}/g, " ");
        if (tag === "css") out = out.replace(/\s*([{};:,>])\s*/g, "$1").replace(/;}/g, "}");
        return `${tag}\`${out}\``;
      });
      return { contents: src, loader: "ts" };
    });
  },
};

// The split editor uses the lit instance of the card (window.__chmLit) instead of bundling its own.
const sharedLit = {
  name: "shared-lit",
  setup(b) {
    b.onResolve({ filter: /^lit$/ }, () => ({ path: "lit", namespace: "shared-lit" }));
    b.onLoad({ filter: /.*/, namespace: "shared-lit" }, () => ({
      contents: "const l = window.__chmLit; export const LitElement = l.LitElement, html = l.html, css = l.css, nothing = l.nothing;",
      loader: "js",
    }));
  },
};

const common = {
  bundle: true, minify: true, format: "esm", target: "es2021", legalComments: "none",
  // Shorten our own private members (_foo); lit internals (_$…) stay untouched.
  mangleProps: /^_[a-zA-Z]/,
  reserveProps: /^_\$/,
};
const define = (split) => ({ __VERSION__: JSON.stringify(pkg.version), __SPLIT__: String(split) });

// 1) Home Assistant upload: card + lazily loaded editor (each file stays below 64 KB).
await build({ ...common, entryPoints: ["src/climate-heatmap-card.ts"], outfile: "dist/climate-heatmap-card.js", define: define(true), plugins: [minifyTemplates] });
// No property mangling here: lit is external, so esbuild could not avoid clashes with lit's own short names.
await build({ ...common, mangleProps: undefined, reserveProps: undefined, entryPoints: ["src/editor.ts"], outfile: "dist/climate-heatmap-card-editor.js", define: define(true), plugins: [minifyTemplates, sharedLit] });
// 2) GitHub/HACS release: everything in one file.
await build({ ...common, entryPoints: ["src/index-single.ts"], outfile: "dist/single/climate-heatmap-card.js", define: define(false), plugins: [minifyTemplates] });
