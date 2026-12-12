# Daybook

A React task planner for adding, completing, filtering, and deleting tasks. Tasks are saved in the current browser.

## Development

Use Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Run `npm run build` for a production build in `dist/`, and `npm run preview` to serve that build locally.

## Routing and styling

React Router gives each task view its own URL. Use `/` for all tasks, `/open` for open tasks, and `/done` for completed tasks. Configure your production host to serve `index.html` for client-side routes so direct visits and refreshes work.

Tailwind CSS is enabled through the Vite plugin. The stylesheet entry point is `src/styles.css`.
