// Optional, dependency-free packager. Run with Node.js from any directory.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const here = (name) => new URL(name, import.meta.url);
const read = (name) => readFileSync(here(name), "utf8");
const data = (name, mime) => "data:" + mime + ";base64," + readFileSync(here(name)).toString("base64");
const list = (dir) => readdirSync(here(dir));
const images = Object.fromEntries(
  list("assets/")
    .filter((n) => n.endsWith(".png") && !n.startsWith("labbra-attore") && n !== "commissione.png")
    .map((n) => [n.slice(0, -4), data("assets/" + n, "image/png")]),
);
const art = process.argv.includes("--png")
  ? "window.embeddedArt=" + JSON.stringify(images) + ";"
  : read("fallback.js");
let css = read("style.css");
let license = "";
for (const f of list("fonts/")) {
  if (f.endsWith(".txt")) license += read("fonts/" + f) + "\n";
  if (f.endsWith(".ttf")) css = css.replaceAll("fonts/" + f, data("fonts/" + f, "font/ttf"));
}
const html = read("index.html")
  .replaceAll("assets/commissione.png", data("assets/commissione.png", "image/png"))
  .replace(/<link rel="stylesheet" href="style.css"\s*\/?>/, () => "<style>" + css + "</style>")
  .replace("<body>", () => "<body>\n<script>" + art + "</script>")
  .replace(/<script src="([a-z]+\.js)"><\/script>/g, (_, name) => "<script>\n" + read(name) + "\n</script>")
  .replace(
    "</body>",
    () => '<script type="text/plain" id="font-licenses">' + license + "</script>\n</body>",
  );
writeFileSync(here("urlo-generazione.html"), html);
