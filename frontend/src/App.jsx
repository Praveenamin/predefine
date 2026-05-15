import { useEffect, useState } from 'react';
import { login, fetchReplies, searchReplies, createReply } from './api.js';

const defaultForm = { title: '', errorPattern: '', response: '', category: '', tags: '' };

function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('predefine_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [auth, setAuth] = useState({ email: '', password: '' });
  const [replies, setReplies] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState([]);
  const [form, setForm] = useState(defaultForm);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (user) {
      loadReplies();
    }
  }, [user]);

  const saveUser = (userData, token) => {
    setUser(userData);
    localStorage.setItem('predefine_user', JSON.stringify(userData));
    localStorage.setItem('predefine_token', token);
  };

  const signOut = () => {
    setUser(null);
    localStorage.removeItem('predefine_user');
    localStorage.removeItem('predefine_token');
    setReplies([]);
    setResults([]);
    setMessage('Signed out successfully.');
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setMessage('Signing in...');
    try {
      const { data } = await login(auth);
      saveUser(data.user, data.token);
      setMessage('Login successful.');
      setAuth({ email: '', password: '' });
    } catch (error) {
      setMessage(error.response?.data?.message || 'Login failed.');
    }
  };

  const loadReplies = async () => {
    try {
      const { data } = await fetchReplies({ limit: 50 });
      setReplies(data.replies || []);
    } catch (error) {
      console.error(error);
    }
  };

  const handleSearch = async (event) => {
    event.preventDefault();
    if (!searchQuery.trim()) {
      setMessage('Enter an error or ticket text to search.');
      return;
    }
    try {
      const { data } = await searchReplies(searchQuery);
      setResults(data.results || []);
      setMessage(`Found ${data.results.length} match(es).`);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Search failed.');
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    try {
      const payload = {
        title: form.title,
        errorPattern: form.errorPattern,
        response: form.response,
        category: form.category || 'General',
        tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean)
      };
      await createReply(payload);
      setForm(defaultForm);
      setMessage('Reply saved successfully.');
      await loadReplies();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Failed to save reply.');
    }
  };

  if (!user) {
    return (
      <main className="container">
        <section className="card">
          <h1>Predefine Replies Login</h1>
          <form onSubmit={handleLogin} className="form-grid">
            <label>
              Email
              <input type="email" value={auth.email} onChange={(e) => setAuth((prev) => ({ ...prev, email: e.target.value }))} required />
            </label>
            <label>
              Password
              <input type="password" value={auth.password} onChange={(e) => setAuth((prev) => ({ ...prev, password: e.target.value }))} required />
            </label>
            <button type="submit">Sign In</button>
          </form>
          <p className="note">Use your admin or tech account to manage replies.</p>
          {message && <div className="alert">{message}</div>}
        </section>
      </main>
    );
  }

  return (
    <main className="container">
      <header className="header">
        <div>
          <h1>Predefine Replies</h1>
          <p>Quickly search and store support replies for repeated cPanel errors.</p>
        </div>
        <div>
          <span>{user.name} ({user.role})</span>
          <button className="secondary" onClick={signOut}>Sign out</button>
        </div>
      </header>

      <section className="grid-two">
        <article className="card">
          <h2>Search by error text</h2>
          <form onSubmit={handleSearch} className="form-grid">
            <label>
              Error / ticket message
              <textarea value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} rows="5" required />
            </label>
            <button type="submit">Search Replies</button>
          </form>
        </article>

        <article className="card">
          <h2>Record a new reply</h2>
          <form onSubmit={handleCreate} className="form-grid">
            <label>
              Title
              <input value={form.title} onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))} required />
            </label>
            <label>
              Error pattern
              <input value={form.errorPattern} onChange={(e) => setForm((prev) => ({ ...prev, errorPattern: e.target.value }))} required />
            </label>
            <label>
              Response
              <textarea value={form.response} onChange={(e) => setForm((prev) => ({ ...prev, response: e.target.value }))} rows="4" required />
            </label>
            <label>
              Category
              <input value={form.category} onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))} placeholder="Mail / DNS / Account" />
            </label>
            <label>
              Tags (comma-separated)
              <input value={form.tags} onChange={(e) => setForm((prev) => ({ ...prev, tags: e.target.value }))} />
            </label>
            <button type="submit">Save Reply</button>
          </form>
        </article>
      </section>

      {message && <div className="alert">{message}</div>}

      <section className="grid-two">
        <article className="card">
          <h2>Search results</h2>
          {results.length === 0 ? <p>No search results yet.</p> : (
            <div className="list">
              {results.map((reply) => (
                <div key={reply._id} className="list-item">
                  <h3>{reply.title}</h3>
                  <p><strong>Error:</strong> {reply.errorPattern}</p>
                  <pre>{reply.response}</pre>
                  <small>{reply.category} · {reply.tags.join(', ')}</small>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="card">
          <h2>Recent stored replies</h2>
          {replies.length === 0 ? <p>No saved replies yet.</p> : (
            <div className="list">
              {replies.map((reply) => (
                <div key={reply._id} className="list-item">
                  <h3>{reply.title}</h3>
                  <p><strong>Error:</strong> {reply.errorPattern}</p>
                  <small>{reply.category} · {reply.tags.join(', ')}</small>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </main>
  );
}

export default App;
