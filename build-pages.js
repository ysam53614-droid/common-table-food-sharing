const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const output = path.join(root, "dist");
fs.mkdirSync(output, { recursive: true });

let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scriptTag = '<script src="app.js"></script>';
if (!html.includes(scriptTag)) {
  throw new Error("Could not find the app script tag in index.html.");
}

html = html
  .replace(
    "<main>",
    '<div class="pages-demo-banner" role="status"><strong>Public demo only:</strong> these are fictional sample listings. Accounts, posting, saving, and reservations are disabled.</div>\n    <main>'
  )
  .replace("<span>available donations</span>", "<span>sample listings</span>")
  .replace("<span>community members</span>", "<span>demo cities</span>")
  .replace("<span>completed pickups</span>", "<span>live pickups (not tracked)</span>")
  .replace(
    scriptTag,
    '<script src="demo-data.js"></script>\n    <script>window.COMMON_TABLE_STATIC_DEMO = true;</script>\n    ' + scriptTag
  );

fs.writeFileSync(path.join(output, "index.html"), html);
for (const filename of ["styles.css", "app.js", "demo-data.js"]) {
  fs.copyFileSync(path.join(root, filename), path.join(output, filename));
}
fs.appendFileSync(
  path.join(output, "styles.css"),
  "\n.pages-demo-banner { padding: 12px 7.2%; background: #fff1d8; color: #5c4216; text-align: center; font-size: 13px; line-height: 1.5; }\n"
);
fs.writeFileSync(path.join(output, "account.html"), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Accounts unavailable — Common Table</title>
    <style>body{margin:0;padding:48px 20px;background:#f7f8f2;color:#1c3024;font:16px/1.6 sans-serif}.notice{max-width:620px;margin:10vh auto;padding:32px;background:#fff;border-radius:12px}a{color:#2f7047;font-weight:700}</style>
  </head>
  <body><main class="notice">
    <h1>Public demo only</h1>
    <p>GitHub Pages hosts a static preview. Sign-in, accounts, food posting, saving, and reservations need the full application server and are not available here.</p>
    <p><a href="./index.html">Return to the Common Table demo</a></p>
  </main></body>
</html>
`);

console.log(`Built GitHub Pages demo in ${output}`);
