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

## AI Query routes

Both routes send authenticated `POST /api/invoke` requests (with the
`X-FE-Session: 1` header) and return users to login if the API responds with
`401`.

### `/ai-query`

Implemented in `src/ai-query.jsx`, this view provides two question textareas
(each up to 4,000 characters) and an **Answer** button:

- Filling in **one** textarea sends `service: "qa.answer"` with `{ query }` and
  displays the returned answer.
- Filling in **both** textareas sends `service: "qa.answer.langchain"` with
  `{ query, other_query }` and displays both answers side-by-side in order as
  **Answer 1** and **Answer 2**.

While waiting for a response, the inputs are read-only and the page shows
`Getting an answer…`. Failed or malformed responses display an error alert.

### `/ai-query-streaming`

Implemented in `src/streaming-query.jsx`, this view provides a single question
textarea (up to 4,000 characters) and an **Answer** button. Submitting sends
`service: "qa.answer.streaming"` with `{ query }` and reads the Server-Sent
Events (`text/event-stream`) response incrementally:

- **`status` events** are appended below the textarea in a readable list with
  a stage badge (for example `started`, `retrieving_documents`,
  `documents_retrieved`, or `generating`) and message.
- **`chunk` events** append text live under **Streaming answer…** as it
  arrives.
- **`done` events** show the final answer under **Answer** and record a
  `completed` event.
- **`error` events** (or truncated/failed HTTP responses) record a `failed`
  event and show an error alert.

Navigating away or unmounting cancels any in-flight stream via
`AbortController`.
