# 14 · Winter layering guide (source)

React + Tailwind + shadcn/ui, built with Vite. The build writes straight into
`challenges/14-winter-layering-guide/`, which is committed, so the local
server, insider and GitHub Pages serve plain files and need no build step.

- Edit here, then from the repo root: `npm run build:14` and commit both folders.
- Dev server with hot reload: `cd apps/14-winter-layering-guide && npm run dev`.
- Sample data: `node scripts/import-notion.mjs [export.csv]` turns a Notion
  "Winter Running Layering Log" CSV into `src/data/sample.json`.
- shadcn components live in `src/components/ui/` (copied from the shadcn
  registry, new-york-v4 style). Add more with `npx shadcn@latest add <name>`.

v1 is a demo: data lives in memory and resets on reload.
