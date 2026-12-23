import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useMatch, useNavigate, useOutletContext } from 'react-router';
import { Reports } from './reports.jsx';
import './styles.css';

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

function apiFetch(path, options) {
  return fetch(`${apiBase}${path}`, { ...options, credentials: 'include' });
}

async function hasSession(signal) {
  const response = await apiFetch('/api/fe_session', { signal, cache: 'no-store' });
  if (response.status === 401) return false;
  if (!response.ok || (await response.json()).logged_in !== true) {
    throw new Error('Unable to verify session');
  }
  return true;
}

const storageKey = 'daybook.tasks';
const initialTasks = [
  { id: 'plan', title: 'Plan the week ahead', done: false },
  { id: 'notes', title: 'Organize project notes', done: false },
  { id: 'desk', title: 'Clear off the desk', done: true },
];
const filters = [
  { label: 'All', path: '/' },
  { label: 'Open', path: '/open' },
  { label: 'Done', path: '/done' },
];

function readTasks() {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved === null ? initialTasks : JSON.parse(saved);
  } catch {
    return initialTasks;
  }
}

function App() {
  const isQueryPage = useMatch("/ai-query");
  const isStreamingQueryPage = useMatch('/ai-query-streaming');
  const isReportsPage = useMatch('/reports');
  const [tasks, setTasks] = useState(readTasks);
  const [draft, setDraft] = useState('');
  const [storageError, setStorageError] = useState(false);
  const doneCount = tasks.filter(task => task.done).length;
  const progress = tasks.length ? Math.round(doneCount / tasks.length * 100) : 0;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(tasks));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [tasks]);

  function addTask(title) {
    const task = { id: crypto.randomUUID(), title, done: false };
    setTasks(current => [...current, task]);
    setDraft('');
  }

  function toggleTask(id) {
    setTasks(current => current.map(task => task.id === id ? { ...task, done: !task.done } : task));
  }

  function removeTask(id) {
    setTasks(current => current.filter(task => task.id !== id));
  }

  return (
    <main className="mx-auto w-[min(940px,calc(100%_-_40px))] pb-[50px] max-[560px]:w-[calc(100%_-_28px)]">
      <header className="masthead flex items-center justify-between gap-3 py-6">
        <nav className="masthead-nav" aria-label="Main navigation">
          <Link className="brand" to="/"><span className="brand-mark" aria-hidden="true">✓</span> Daybook</Link>
          <NavLink className="add" to="/ai-query">AI Query</NavLink>
          <NavLink className="add" to="/ai-query-streaming">AI Query Streaming</NavLink>
          <NavLink className="add" to="/reports">Reports</NavLink>
        </nav>
        <time>{new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric' })}</time>
      </header>
      {!isQueryPage && !isStreamingQueryPage && !isReportsPage && <section className="hero" aria-labelledby="page-title">
        <h1 id="page-title">Your task list<span>.</span></h1>
        <div className="progress-panel">
          <div className="progress-label"><label htmlFor="progress">Progress</label><strong>{progress}%</strong></div>
          <progress id="progress" max="100" value={progress} />
          <p aria-live="polite">{doneCount} of {tasks.length} tasks complete</p>
        </div>
      </section>}
      <Outlet context={{ tasks, draft, setDraft, storageError, addTask, toggleTask, removeTask }} />
    </main>
  );
}

function TaskBoard({ filter }) {
  const { tasks, draft, setDraft, storageError, addTask, toggleTask, removeTask } = useOutletContext();
  const navigate = useNavigate();
  const visibleTasks = tasks.filter(task => filter === 'All' || task.done === (filter === 'Done'));

  function handleSubmit(event) {
    event.preventDefault();
    const title = draft.trim();
    if (!title) return;
    addTask(title);
    if (filter === 'Done') navigate('/open');
  }

  return (
    <section className="board" aria-labelledby="tasks-title">
      <div className="flex items-center justify-between gap-2.5">
        <h2 id="tasks-title">Tasks</h2>
        <nav className="filters flex gap-0.5" aria-label="Filter tasks">
          {filters.map(({ label, path }) => (
            <NavLink key={path} to={path} end>{label}</NavLink>
          ))}
        </nav>
      </div>
      <form onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="task-title">New task</label>
        <input id="task-title" value={draft} onChange={event => setDraft(event.target.value)} placeholder="What needs doing?" maxLength={240} />
        <button className="add" type="submit" disabled={!draft.trim()}>Add task</button>
      </form>
      {storageError && <p role="status">Browser storage is unavailable. Changes may disappear when you reload.</p>}
      {visibleTasks.length ? (
        <ul>
          {visibleTasks.map(task => (
            <li key={task.id} className={task.done ? 'done' : undefined}>
              <label>
                <input type="checkbox" checked={task.done} onChange={() => toggleTask(task.id)} />
                <span>{task.title}</span>
              </label>
              <button className="remove" type="button" aria-label={`Delete ${task.title}`} onClick={() => removeTask(task.id)}>×</button>
            </li>
          ))}
        </ul>
      ) : <p className="empty">{filter === 'All' ? 'Add a task to get started.' : filter === 'Open' ? 'No open tasks.' : 'No completed tasks yet.'}</p>}
    </section>
  );
}

function AIQuery({ onSessionExpired }) {
  const [question, setQuestion] = useState('');
  const [otherQuestion, setOtherQuestion] = useState('');
  const [answers, setAnswers] = useState([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleAnswer(event) {
    event.preventDefault();
    const [query, otherQuery] = [question.trim(), otherQuestion.trim()];
    if (pending || (!query && !otherQuery)) return;

    const parallel = Boolean(query && otherQuery);
    const service = parallel ? 'qa.answer.langchain' : 'qa.answer';
    const input = parallel ? { query, other_query: otherQuery } : { query: query || otherQuery };

    setPending(true);
    setAnswers([]);
    setError('');

    try {
      const response = await apiFetch('/api/invoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FE-Session': '1' },
        body: JSON.stringify({ service, input }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      if (!response.ok) throw new Error('Query failed');
      const result = await response.json();
      const received = parallel ? result.output?.answers : [result.output?.answer];
      if (!Array.isArray(received) || received.length !== (parallel ? 2 : 1) ||
          received.some(answer => typeof answer !== 'string' || !answer.trim())) {
        throw new Error('Missing answer');
      }
      setAnswers(received);
    } catch {
      setError('Unable to get an answer. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="board query-board" aria-labelledby="query-title">
      <h1 id="query-title">AI Query</h1>
      <form className="query-form" onSubmit={handleAnswer}>
        <label className="sr-only" htmlFor="ai-question">Your question</label>
        <textarea
          id="ai-question"
          rows={3}
          value={question}
          onChange={event => setQuestion(event.target.value)}
          placeholder="My question is..."
          maxLength={4000}
          readOnly={pending}
        />
        <button className="add" type="submit" disabled={pending || (!question.trim() && !otherQuestion.trim())}>Answer</button>
        <label className="sr-only" htmlFor="other-ai-question">Your other question</label>
        <textarea
          id="other-ai-question"
          rows={3}
          value={otherQuestion}
          onChange={event => setOtherQuestion(event.target.value)}
          placeholder="My other question is..."
          maxLength={4000}
          readOnly={pending}
        />
      </form>
      <div role="status">
        {pending && <p>Getting an answer…</p>}
        {answers.map((answer, index) => (
          <div key={index}>
            {answers.length === 2 && <h2>Answer {index + 1}</h2>}
            <p className="query-answer">{answer}</p>
          </div>
        ))}
      </div>
      {error && <p className="login-error" role="alert">{error}</p>}
    </section>
  );
}

function parseSseEvent(block) {
  let eventName = 'message';
  const dataLines = [];
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (!dataLines.length) return null;
  try {
    return { event: eventName, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return null;
  }
}

function AIQueryStreaming({ onSessionExpired }) {
  const [question, setQuestion] = useState('');
  const [events, setEvents] = useState([]);
  const [answer, setAnswer] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const abortRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function handleAnswer(event) {
    event.preventDefault();
    const query = question.trim();
    if (pending || !query) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setPending(true);
    setEvents([]);
    setAnswer('');
    setDone(false);
    setError('');

    let nextId = 0;
    let receivedTerminalEvent = false;

    function pushEvent(stage, message) {
      nextId += 1;
      setEvents(current => [...current, { id: nextId, stage, message }]);
    }

    function processBlock(block) {
      const parsed = parseSseEvent(block);
      if (!parsed) return;
      const { event: eventName, data } = parsed;

      if (eventName === 'status') {
        const message = typeof data?.message === 'string' && data.message.trim()
          ? data.message
          : (data?.stage ?? 'Working…');
        pushEvent(data?.stage ?? 'status', message);
      } else if (eventName === 'chunk') {
        if (typeof data?.text === 'string') {
          setAnswer(current => current + data.text);
        }
      } else if (eventName === 'done') {
        receivedTerminalEvent = true;
        if (typeof data?.output?.answer === 'string') {
          setAnswer(data.output.answer);
        }
        setDone(true);
        pushEvent(data?.stage ?? 'completed', 'Answer complete');
      } else if (eventName === 'error') {
        receivedTerminalEvent = true;
        const message = typeof data?.message === 'string' && data.message.trim()
          ? data.message
          : 'Unable to get an answer. Please try again.';
        setError(message);
        pushEvent(data?.stage ?? 'failed', message);
      }
    }

    try {
      const response = await apiFetch('/api/invoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FE-Session': '1' },
        body: JSON.stringify({ service: 'qa.answer.streaming', input: { query } }),
        signal: controller.signal,
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      if (!response.ok) throw new Error('Streaming query failed');
      if (!response.body) throw new Error('Streaming response body unavailable');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done: streamDone } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

        let separatorIndex = buffer.indexOf('\n\n');
        while (separatorIndex !== -1) {
          const block = buffer.slice(0, separatorIndex);
          buffer = buffer.slice(separatorIndex + 2);
          if (block.trim()) processBlock(block);
          separatorIndex = buffer.indexOf('\n\n');
        }
      }

      buffer += decoder.decode().replace(/\r\n/g, '\n');
      if (buffer.trim()) processBlock(buffer);

      if (!receivedTerminalEvent) {
        setError('The stream ended before completing.');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setError('Unable to get an answer. Please try again.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setPending(false);
    }
  }

  return (
    <section className="board query-board" aria-labelledby="streaming-query-title">
      <h1 id="streaming-query-title">AI Query Streaming</h1>
      <form className="query-form" onSubmit={handleAnswer}>
        <label className="sr-only" htmlFor="ai-streaming-question">Your question</label>
        <textarea
          id="ai-streaming-question"
          rows={3}
          value={question}
          onChange={event => setQuestion(event.target.value)}
          placeholder="My question is..."
          maxLength={4000}
          readOnly={pending}
        />
        <button className="add" type="submit" disabled={pending || !question.trim()}>Answer</button>
      </form>
      <div className="stream-output" aria-live="polite">
        {events.length > 0 && (
          <div className="stream-events">
            <h2>Events</h2>
            <ul>
              {events.map(item => (
                <li key={item.id} className={item.stage === 'failed' ? 'stream-event-error' : undefined}>
                  <span className="stream-stage">{item.stage}</span>
                  <span>{item.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {(answer || (pending && events.length === 0)) && (
          <div className="stream-answer">
            <h2>{done ? 'Answer' : 'Streaming answer…'}</h2>
            {answer && <p className="query-answer">{answer}</p>}
          </div>
        )}
      </div>
      {error && <p className="login-error" role="alert">{error}</p>}
    </section>
  );
}

function NotFound() {
  return (
    <section className="board" aria-labelledby="not-found-title">
      <h2 id="not-found-title">Page not found</h2>
      <Link className="mt-2 inline-block underline" to="/">Back to all tasks</Link>
    </section>
  );
}

function Login({ onLogin }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError('');

    try {
      const response = await apiFetch('/api/fe_login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fe_username: fields.get('username'),
          fe_password: fields.get('password'),
        }),
      });

      if (response.status === 403) {
        setError('The user name or password is incorrect.');
      } else if (!response.ok) {
        setError('Unable to log in. Please try again.');
      } else if (await hasSession()) {
        onLogin();
      } else {
        setError('The browser could not start a session. Check that cookies are enabled.');
      }
    } catch {
      setError('Unable to log in. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="login-layout">
      <section className="board" aria-labelledby="login-title">
        <h1 id="login-title">Log in<span>.</span></h1>
        <form className="login-form" onSubmit={handleLogin}>
          <label htmlFor="login-username">User name</label>
          <input id="login-username" name="username" autoComplete="username" required />
          <label htmlFor="login-password">Password</label>
          <input id="login-password" name="password" type="password" autoComplete="current-password" required />
          <button className="add" type="submit" disabled={pending}>
            {pending ? 'Logging in…' : 'Log in'}
          </button>
          {error && <p className="login-error" role="alert">{error}</p>}
        </form>
      </section>
    </main>
  );
}

function SessionRoutes() {
  const location = useLocation();
  const [session, setSession] = useState('checking');
  const [attempt, setAttempt] = useState(0);
  const expireSession = useCallback(() => setSession('anonymous'), []);

  useEffect(() => {
    const controller = new AbortController();
    hasSession(controller.signal).then(loggedIn => {
      if (!controller.signal.aborted) {
        setSession(loggedIn ? 'authenticated' : 'anonymous');
      }
    }).catch(() => {
      if (!controller.signal.aborted) setSession('unavailable');
    });
    return () => controller.abort();
  }, [attempt]);

  if (session === 'checking') {
    return <main className="login-layout"><p role="status">Checking session…</p></main>;
  }

  if (session === 'unavailable') {
    return (
      <main className="login-layout">
        <p role="alert">Unable to check your session.</p>
        <button className="add" type="button" onClick={() => {
          setSession('checking');
          setAttempt(current => current + 1);
        }}>Try again</button>
      </main>
    );
  }

  const signedIn = session === 'authenticated';
  const returnTo = location.state?.returnTo ?? '/';

  return (
    <Routes>
      <Route path="/login" element={signedIn
        ? <Navigate to={returnTo} replace />
        : <Login onLogin={() => setSession('authenticated')} />}
      />
      <Route element={signedIn ? <App /> : <Navigate to="/login" replace state={{
        returnTo: { pathname: location.pathname, search: location.search, hash: location.hash },
      }} />}>
        {filters.map(({ label, path }) => (
          <Route key={path} path={path} element={<TaskBoard filter={label} />} />
        ))}
        <Route path="/ai-query" element={<AIQuery onSessionExpired={expireSession} />} />
        <Route path="/ai-query-streaming" element={<AIQueryStreaming onSessionExpired={expireSession} />} />
        <Route path="/reports" element={<Reports apiFetch={apiFetch} onSessionExpired={expireSession} />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter basename={import.meta.env.BASE_URL}>
    <SessionRoutes />
  </BrowserRouter>,
);
