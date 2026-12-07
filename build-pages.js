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
for (const filename of ["styles.css", "account.css", "app.js", "demo-data.js"]) {
  fs.copyFileSync(path.join(root, filename), path.join(output, filename));
}
fs.appendFileSync(
  path.join(output, "styles.css"),
  "\n.pages-demo-banner { padding: 12px 7.2%; background: #fff1d8; color: #5c4216; text-align: center; font-size: 13px; line-height: 1.5; }\n"
);
fs.appendFileSync(
  path.join(output, "account.css"),
  "\n.pages-demo-banner { padding: 12px 7.2%; background: #fff1d8; color: #5c4216; text-align: center; font-size: 12px; line-height: 1.5; }\n.account-preview-note { margin: 0 0 16px; padding: 12px; border-radius: 4px; background: #fff1d8; color: #5c4216; font-size: 10px; line-height: 1.6; }\n.account-field input:disabled { color: #858d83; background: #f3f5f0; cursor: not-allowed; }\n");
fs.writeFileSync(path.join(output, "account.html"), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#f7f8f2">
    <title>Sign-in preview — Common Table</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="./account.css">
  </head>
  <body>
    <div class="pages-demo-banner" role="status"><strong>Demo only:</strong> sign-in is a visual preview. Don't enter your email or password; this site does not accept or store credentials.</div>
    <main class="account-page">
      <section class="account-story" aria-label="About Common Table">
        <a class="brand" href="./index.html" aria-label="Common Table home">
          <span class="brand-mark" aria-hidden="true">♡</span>
          <span>common<span class="brand-light">table</span></span>
        </a>
        <div class="story-copy">
          <span class="eyebrow"><i></i> GOOD FOOD, SHARED LOCALLY</span>
          <h1>A seat at the table<br>starts <em>right here.</em></h1>
          <p>Explore the sign-in experience for the Common Table food-sharing platform.</p>
        </div>
        <div class="story-note"><span>✳</span><p>Every good meal starts<br>with a neighbor.</p></div>
        <span class="story-index">COMMON TABLE · INDIA</span>
      </section>
      <section class="account-form-panel" aria-labelledby="account-heading">
        <a class="back-link" href="./index.html">← Back to food listings</a>
        <div class="form-wrap">
          <div class="form-intro">
            <span class="eyebrow"><i></i> YOUR COMMUNITY, ONE TABLE</span>
            <h2 id="account-heading">Welcome back.</h2>
            <p>This public preview does not connect to real accounts.</p>
          </div>
          <div class="account-tabs" role="tablist" aria-label="Account options">
            <button type="button" class="account-tab active" role="tab" aria-selected="true" disabled>Sign in</button>
            <button type="button" class="account-tab" role="tab" aria-selected="false" disabled>Create account</button>
          </div>
          <p class="account-preview-note" role="note">For your safety, the fields and buttons below are disabled. No credentials are requested or saved.</p>
          <div aria-label="Sign-in form preview">
            <label class="account-field">Email address
              <input type="email" placeholder="Unavailable in this demo" autocomplete="off" disabled>
            </label>
            <label class="account-field">Password
              <input type="password" placeholder="Password entry disabled" autocomplete="off" disabled>
            </label>
            <button class="submit-button" type="button" disabled>Sign-in unavailable in demo</button>
          </div>
          <div class="account-footer"><span class="footer-leaf">✳</span><p>Good food belongs in good hands.<br><span>Real sign-in needs a secure application server.</span></p></div>
        </div>
        <p class="legal-note">This page is a visual preview only. No account data is collected.</p>
      </section>
    </main>
  </body>
</html>
`);

console.log(`Built GitHub Pages demo in ${output}`);
