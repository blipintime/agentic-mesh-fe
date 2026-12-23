import { useEffect, useRef, useState } from 'react';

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

export function AIQueryStreaming({ apiFetch, onSessionExpired }) {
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
