# solidify-lang.github.io

The Solidify organization website, served by GitHub Pages at
**https://solidify-lang.github.io/**.

It is a single static page with hash-routed tabs:

| Tab | Hash |
|---|---|
| Overview | `#overview` |
| Language | `#language` |
| Examples | `#examples` |
| Internals | `#internals` |
| Roadmap | `#roadmap` |

No build step and no external dependencies. `index.html`, `styles.css` and
`app.js` are the whole site. Tabs are accessible (`role="tablist"` / arrow keys),
code samples are highlighted by a small local highlighter, and every block gets
a copy button.

## Preview

```powershell
python -m http.server 8080
# open http://localhost:8080/
```

## Publish

Pages is served from the `main` branch root. Push changes to `main`; GitHub
rebuilds automatically. The source of truth is the project's `github/pages/`
staging directory; the organization publish script pushes it here.
