/** What the HTML playground opens with when an assignment has no own files. */
export const HTML_STARTER: Record<string, string> = {
  "/index.html": `<!DOCTYPE html>
<html>
  <head>
    <title>Hello</title>
    <link rel="stylesheet" href="/styles.css" />
  </head>
  <body>
    <h1>Hello world!</h1>
    <script src="/index.js"></script>
  </body>
</html>
`,
  "/styles.css": `body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  margin: 2rem;
}
`,
  "/index.js": `console.log("Welcome to Tutly Playgrounds");
`,
};
