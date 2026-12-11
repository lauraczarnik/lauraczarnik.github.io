/* Genera /en/ y /pl/ a partir de las páginas en español y de js/translations.js.
   Después de cambiar una página o una traducción, ejecuta desde la raíz:
     node herramientas/generar-idiomas.js
   No edites a mano los archivos de /en/ y /pl/: se sobrescriben. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const SITE = "https://lauraczarnikactriz.com/";
const PAGES = ["index", "about", "book", "portfolio", "contact", "privacidad", "aviso-legal"];
const LANGS = ["es", "pl", "en"];
const LOCALE = { en: "en_US", pl: "pl_PL" };
const JOB = { en: "Actress", pl: "Aktorka" };
const VIDEO = { en: "Laura Czarnik's videobook", pl: "Videobook Laury Czarnik" };

// Textos que están escritos directamente en las páginas, sin clave de traducción.
const LITERALS = {
  "Tu navegador no soporta el elemento de video.": {
    en: "Your browser does not support video.", pl: "Twoja przeglądarka nie obsługuje wideo." },
  "Video portada silenciado, que muestra trabajos de la actriz Laura Czarnik": {
    en: "Muted cover video showing the work of actress Laura Czarnik",
    pl: "Wyciszone wideo przedstawiające prace aktorki Laury Czarnik" },
  "Retrato de la actriz Laura Czarnik": {
    en: "Portrait of actress Laura Czarnik", pl: "Portret aktorki Laury Czarnik" },
  "Videobook de la actriz Laura Czarnik\"": {
    en: "Videobook of actress Laura Czarnik\"", pl: "Videobook aktorki Laury Czarnik\"" },
  "Laura Czarnik, actriz polaca criada en Madrid\"": {
    en: "Laura Czarnik, a Polish actress raised in Madrid\"",
    pl: "Laura Czarnik, polska aktorka wychowana w Madrycie\"" },
  "aria-label=\"Cerrar\"": { en: "aria-label=\"Close\"", pl: "aria-label=\"Zamknij\"" }
};

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "js/translations.js"), "utf8"), sandbox);
const DICT = sandbox.window.SITE_I18N;

const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const text = (lang, key) => {
  const value = key.split(".").reduce((acc, part) => acc && acc[part], DICT[lang]);
  if (typeof value !== "string") throw new Error(`Falta la traducción ${lang}: ${key}`);
  return value;
};
const file = (page) => (page === "index" ? "" : page + ".html");
const dir = (lang) => (lang === "es" ? "" : lang + "/");
const url = (lang, page) => SITE + dir(lang) + file(page);

function replaceOnce(html, regex, value, what) {
  if (!regex.test(html)) throw new Error("No se encuentra: " + what);
  return html.replace(regex, value);
}

// Enlaces entre idiomas: cabecera (hreflang) y selector visible.
function linkLanguages(html, lang, page) {
  html = html.replace(/[ \t]*<link rel="alternate" hreflang=[^>]*>\n/g, "");
  const tags = LANGS.map((l) => `        <link rel="alternate" hreflang="${l}" href="${url(l, page)}">\n`).join("") +
    `        <link rel="alternate" hreflang="x-default" href="${url("es", page)}">\n`;
  html = replaceOnce(html, /[ \t]*<link rel="canonical"[^>]*>\n/,
    () => `        <link rel="canonical" href="${url(lang, page)}">\n${tags}`, "canonical en " + page);

  const up = lang === "es" ? "" : "../";
  return replaceOnce(html, /<a [^>]*data-lang="(\w+)"[^>]*>/g, (m, l) => {
    const href = l === lang ? file(page) || "./" : up + dir(l) + file(page) || "./";
    return `<a href="${href}" data-lang="${l}" hreflang="${l}"${l === lang ? ' class="active" aria-current="true"' : ""}>`;
  }, "selector de idioma en " + page);
}

function translate(html, lang, page) {
  html = html.replace(/<!--[\s\S]*?-->/g, "").replace(/\n(?:[ \t]*\n)+/g, "\n");

  html = html.replace(/(<(\w+)[^>]*?) data-i18n="([^"]+)"([^>]*>)([^<]*)(<\/\2>)/g,
    (m, open, tag, key, rest, old, close) => open + rest + esc(text(lang, key)) + close);
  html = html.replace(/(<(\w+)[^>]*?) data-i18n-html="([^"]+)"([^>]*>)[\s\S]*?(<\/\2>)/g,
    (m, open, tag, key, rest, close) => open + rest + text(lang, key) + close);
  html = html.replace(/<[^>]* data-i18n-attr="([^"]+)"[^>]*>/g, (tag, pairs) => {
    let out = tag.replace(/ data-i18n-attr="[^"]*"/, "");
    pairs.split(";").forEach((pair) => {
      const [attr, key] = pair.split(":").map((s) => s.trim());
      out = replaceOnce(out, new RegExp(`(\\s${attr}=")[^"]*"`), (m, a) => a + esc(text(lang, key)) + '"', `${attr} (${key})`);
    });
    return out;
  });
  if (/data-i18n/.test(html)) throw new Error("Quedan textos sin traducir en " + page);

  for (const [es, tr] of Object.entries(LITERALS)) html = html.split(es).join(tr[lang]);

  const title = text(lang, `meta.${page}_title`);
  const desc = text(lang, `meta.${page}_desc`);
  const og = { title, description: desc, url: url(lang, page), locale: LOCALE[lang] };
  for (const [name, value] of Object.entries(og)) {
    html = replaceOnce(html, new RegExp(`(<meta property="og:${name}" content=")[^"]*`), (m, a) => a + esc(value), "og:" + name);
  }
  html = html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (m, a, json, b) => {
    const data = Object.assign(JSON.parse(json), { description: desc });
    if (data["@type"] === "Person") data.jobTitle = JOB[lang];
    else data.name = VIDEO[lang];
    return `${a}\n${JSON.stringify(data, null, 2)}\n        ${b}`;
  });

  html = replaceOnce(html, /<html([^>]*) lang="es"/, `<html$1 lang="${lang}"`, "lang");
  return html
    .replace(/((?:href|src|poster)=")(css|js|img|fontawesome|font-flaticon)\//g, "$1../$2/")
    .replace(/url\((['"]?)img\//g, "url($1../img/");
}

for (const page of PAGES) {
  const source = path.join(ROOT, page + ".html");
  const raw = fs.readFileSync(source, "utf8");
  const es = raw.replace(/\r\n/g, "\n");

  const linked = linkLanguages(es, "es", page);
  if (linked !== es) fs.writeFileSync(source, raw.includes("\r\n") ? linked.replace(/\n/g, "\r\n") : linked);

  for (const lang of ["en", "pl"]) {
    fs.mkdirSync(path.join(ROOT, lang), { recursive: true });
    fs.writeFileSync(path.join(ROOT, lang, page + ".html"), linkLanguages(translate(es, lang, page), lang, page));
  }
}

const entries = PAGES.flatMap((page) => LANGS.map((lang) => `  <url>
    <loc>${url(lang, page)}</loc>
${LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${url(l, page)}"/>`).join("\n")}
    <xhtml:link rel="alternate" hreflang="x-default" href="${url("es", page)}"/>
  </url>`));
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join("\n")}
</urlset>
`);
console.log("Páginas /en/ y /pl/ y sitemap.xml generados.");
