import { useState } from 'react';

export function AIQuery({ apiFetch, onSessionExpired }) {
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
