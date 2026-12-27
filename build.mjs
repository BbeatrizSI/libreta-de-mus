// Compila la web a dist/, que se puede subir a cualquier alojamiento de páginas estáticas.
// `npm run build` una vez; `npm run dev` recompila al guardar (recarga el navegador a mano).
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import * as esbuild from "esbuild";
import { compile } from "tailwindcss";

const require = createRequire(import.meta.url);
const raiz = import.meta.dirname;
const salida = join(raiz, "dist");
const vigilar = process.argv.includes("--watch");

async function estilos() {
  const ruta = join(raiz, "src/estilos.css");
  const { build } = await compile(await readFile(ruta, "utf8"), {
    base: dirname(ruta),
    loadStylesheet: async (id) => {
      const path = require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
      return { path, base: dirname(path), content: await readFile(path, "utf8") };
    },
  });
  // Tailwind ignora lo que no sea una clase, así que basta con trocear el código.
  const clases = new Set();
  for (const f of await readdir(join(raiz, "src")))
    if (f.endsWith(".tsx"))
      for (const c of (await readFile(join(raiz, "src", f), "utf8")).split(/[\s"'`]+/)) clases.add(c);
  const { code } = await esbuild.transform(build([...clases]), { loader: "css", minify: !vigilar });
  await writeFile(join(salida, "app.css"), code);
}

const opciones = {
  entryPoints: [join(raiz, "src/main.tsx")],
  outfile: join(salida, "app.js"),
  bundle: true,
  format: "esm",
  jsx: "automatic",
  target: ["es2020", "safari15"],
  minify: !vigilar,
  define: { "process.env.NODE_ENV": vigilar ? '"development"' : '"production"' },
  plugins: [{ name: "estilos", setup: (b) => b.onEnd(async (r) => {
    if (r.errors.length) return;
    await estilos();
    console.log("Compilado", new Date().toLocaleTimeString());
  }) }],
};

await mkdir(salida, { recursive: true });
await cp(join(raiz, "public"), salida, { recursive: true });
if (vigilar) await (await esbuild.context(opciones)).watch();
else await esbuild.build(opciones);
