# Daybook

A React task planner for adding, completing, filtering, and deleting tasks. Tasks are saved in the current browser.

## Development

Use Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Run `npm run build` for a production build in `dist/`, and `npm run preview` to serve that build locally.

## Production

Build with

```sh
VITE_API_BASE_URL=/mypythonapp npm run build
```

## Routing and styling

React Router gives each task view its own URL. Use `/` for all tasks, `/open` for open tasks, and `/done` for completed tasks. Configure your production host to serve `index.html` for client-side routes so direct visits and refreshes work.

Tailwind CSS is enabled through the Vite plugin. The stylesheet entry point is `src/styles.css`.

## Login

Daybook redirects signed-out users to `/approot/login`. Successful login returns
users to the page they requested. The frontend checks the session cookie on
page load so a refresh preserves the signed-in view for a valid session.

Set `VITE_API_BASE_URL` before running Vite or building. It defaults to the
current origin. Use a same-origin base such as `/backend` if your reverse proxy
mounts the API under a prefix. The frontend appends `/api/fe_login` and
`/api/fe_session` to that base. In production, serve the frontend and API on
the same HTTPS origin so the browser can use the API's secure session cookie.

For local development, run `mywebsite-api` on `127.0.0.1:8000` with the login
environment variables configured. Leave `VITE_API_BASE_URL` unset so Vite
proxies `/api` requests to that server. Open the app with `localhost` for local
testing of the secure cookie.
