import { useEffect, useState } from 'react';
import {
  login, changePassword, fetchReplies, searchReplies, createReply, updateReply, deleteReply,
  listUsers, createUser, updateUser, deleteUser
} from './api.js';
import { can, PERMISSIONS as P } from './rbac.js';

const defaultForm = { title: '', errorPattern: '', response: '', category: '', tags: '' };
const defaultNewUser = { name: '', email: '', password: '', role: 'tech' };
const defaultPwForm = { currentPassword: '', newPassword: '', confirm: '' };

function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('predefine_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [auth, setAuth] = useState({ email: '', password: '' });
  const [replies, setReplies] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilters, setSearchFilters] = useState({ category: '', tag: '' });
  const [results, setResults] = useState([]);
  const [quickReplies, setQuickReplies] = useState([]);
  const [quickOpenId, setQuickOpenId] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [editingId, setEditingId] = useState(null);
  const [users, setUsers] = useState([]);
  const [newUser, setNewUser] = useState(defaultNewUser);
  const [pwForm, setPwForm] = useState(defaultPwForm);
  const [message, setMessage] = useState('');
  const [view, setView] = useState('search');
  const [theme, setTheme] = useState(() => localStorage.getItem('predefine_theme') || 'dark');

  const role = user?.role;
  const canManageUsers = can(role, P.USER_MANAGE);
  const canCreateReply = can(role, P.REPLY_CREATE);
  const canDeleteReply = can(role, P.REPLY_DELETE);
  const canEditReply = (reply) =>
    can(role, P.REPLY_UPDATE_ANY) || String(reply.createdBy) === String(user?.id);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('predefine_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  // Esc closes the confirm dialog.
  useEffect(() => {
    if (!confirmDialog) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setConfirmDialog(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDialog]);

  useEffect(() => {
    if (user) {
      loadReplies();
      loadQuickReplies();
      if (canManageUsers) loadUsers();
    }
  }, [user]);

  // Keep the quick list fresh when returning to the Search view.
  useEffect(() => {
    if (user && view === 'search') loadQuickReplies();
  }, [view]);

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
    setUsers([]);
    setPwForm(defaultPwForm);
    setView('search');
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

  const loadUsers = async () => {
    try {
      const { data } = await listUsers();
      setUsers(data.users || []);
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
      const filters = {};
      if (searchFilters.category.trim()) filters.category = searchFilters.category.trim();
      if (searchFilters.tag.trim()) filters.tag = searchFilters.tag.trim();
      const { data } = await searchReplies(searchQuery, filters);
      const list = data.results || [];
      setResults(list);
      const sem = list.filter((r) => r.matchType === 'semantic').length;
      const fuzzy = list.filter((r) => r.matchType === 'fuzzy').length;
      const extra = [
        sem ? `${sem} by meaning` : '',
        fuzzy ? `${fuzzy} approximate` : ''
      ].filter(Boolean).join(', ');
      setMessage(`Found ${list.length} match(es)` + (extra ? ` (${extra})` : '') + '.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Search failed.');
    }
  };

  // All replies tagged "quick", shown automatically atop the Search view.
  const loadQuickReplies = async () => {
    try {
      const { data } = await fetchReplies({ tag: 'quick', limit: 100 });
      setQuickReplies(data.replies || []);
    } catch (error) {
      console.error(error);
    }
  };

  const startEdit = (reply) => {
    setEditingId(reply._id);
    setForm({
      title: reply.title || '',
      errorPattern: reply.errorPattern || '',
      response: reply.response || '',
      category: reply.category || '',
      tags: (reply.tags || []).join(', ')
    });
    setView('new');
    setMessage(`Editing "${reply.title}". Update the form and save.`);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(defaultForm);
    setView('library');
    setMessage('Edit cancelled.');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const payload = {
      title: form.title,
      errorPattern: form.errorPattern,
      response: form.response,
      category: form.category || 'General',
      tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean)
    };
    try {
      if (editingId) {
        await updateReply(editingId, payload);
        setMessage('Reply updated successfully.');
      } else {
        await createReply(payload);
        setMessage('Reply saved successfully.');
      }
      setForm(defaultForm);
      setEditingId(null);
      await loadReplies();
      setView('library');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Failed to save reply.');
    }
  };

  const handleDelete = (reply) => {
    setConfirmDialog({
      title: 'Delete reply',
      message: `“${reply.title}” will be permanently deleted. This can’t be undone.`,
      confirmLabel: 'Delete reply',
      onConfirm: async () => {
        try {
          await deleteReply(reply._id);
          setMessage('Reply deleted successfully.');
          if (editingId === reply._id) {
            setEditingId(null);
            setForm(defaultForm);
          }
          await loadReplies();
          await loadQuickReplies();
        } catch (error) {
          setMessage(error.response?.data?.message || 'Failed to delete reply.');
        }
      }
    });
  };

  const handleCreateUser = async (event) => {
    event.preventDefault();
    try {
      await createUser(newUser);
      setNewUser(defaultNewUser);
      setMessage(`User ${newUser.email} created.`);
      await loadUsers();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Failed to create user.');
    }
  };

  const handleChangeRole = async (target, nextRole) => {
    try {
      await updateUser(target.id, { role: nextRole });
      setMessage(`${target.email} is now ${nextRole}.`);
      await loadUsers();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Failed to change role.');
    }
  };

  const handleToggleActive = async (target) => {
    try {
      await updateUser(target.id, { active: !target.active });
      setMessage(`${target.email} ${target.active ? 'deactivated' : 'activated'}.`);
      await loadUsers();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Failed to update user.');
    }
  };

  const handleDeleteUser = (target) => {
    setConfirmDialog({
      title: 'Delete user',
      message: `${target.email} will be permanently removed and lose all access. This can’t be undone.`,
      confirmLabel: 'Delete user',
      onConfirm: async () => {
        try {
          await deleteUser(target.id);
          setMessage(`User ${target.email} deleted.`);
          await loadUsers();
        } catch (error) {
          setMessage(error.response?.data?.message || 'Failed to delete user.');
        }
      }
    });
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    if (pwForm.newPassword.length < 6) {
      setMessage('New password must be at least 6 characters.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirm) {
      setMessage('New password and confirmation do not match.');
      return;
    }
    try {
      await changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword
      });
      setPwForm(defaultPwForm);
      setMessage('Password updated successfully.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Failed to change password.');
    }
  };

  const handleResetUserPassword = async (target) => {
    const next = window.prompt(`Set a new password for ${target.email} (min 6 characters):`);
    if (next === null) return;
    if (next.length < 6) {
      setMessage('Password must be at least 6 characters.');
      return;
    }
    try {
      await updateUser(target.id, { password: next });
      setMessage(`Password reset for ${target.email}.`);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Failed to reset password.');
    }
  };

  const themeToggle = (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggleTheme}
      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      aria-label="Toggle color theme"
    >
      {theme === 'dark' ? '☀' : '☾'}
    </button>
  );

  const copyToClipboard = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback for non-secure contexts (e.g. plain http on :8000)
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleCopy = async (reply) => {
    const ok = await copyToClipboard(reply.response || '');
    setMessage(
      ok ? 'Reply copied to clipboard.' : 'Could not copy — select the text manually.'
    );
  };

  // Copy is always available; Edit/Delete remain permission-gated.
  const replyActions = (reply) => (
    <div className="actions">
      <button type="button" className="secondary" onClick={() => handleCopy(reply)}>
        Copy
      </button>
      {canEditReply(reply) && (
        <button type="button" className="secondary" onClick={() => startEdit(reply)}>Edit</button>
      )}
      {canDeleteReply && (
        <button type="button" className="secondary" onClick={() => handleDelete(reply)}>Delete</button>
      )}
    </div>
  );

  if (!user) {
    return (
      <main className="auth-shell">
        <div className="auth-theme">{themeToggle}</div>
        <section className="card auth-card">
          <div className="brand-mark">PR</div>
          <h1>Predefine Replies</h1>
          <p className="subnote">Sign in to your support workspace</p>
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

  const navItems = [
    { key: 'search', icon: '🔍', label: 'Search', show: true },
    { key: 'new', icon: '＋', label: editingId ? 'Edit' : 'New', show: canCreateReply || !!editingId },
    { key: 'library', icon: '▤', label: 'Library', show: true },
    { key: 'account', icon: '⚙', label: 'Account', show: true },
    { key: 'users', icon: '☷', label: 'Users', show: canManageUsers }
  ].filter((i) => i.show);

  return (
    <main className="container">
      <header className="header">
        <div className="brand">
          <div className="brand-mark">PR</div>
          <div>
            <h1>Predefine Replies</h1>
            <p>Quickly search and store support replies for repeated cPanel errors.</p>
          </div>
        </div>
        <div className="header-right">
          {themeToggle}
          <span className="user-chip"><strong>{user.name}</strong> · {user.role}</span>
          <button className="secondary" onClick={signOut}>Sign out</button>
        </div>
      </header>

      <nav className="iconnav" aria-label="Sections">
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`iconnav-tile${view === item.key ? ' is-active' : ''}`}
            aria-current={view === item.key ? 'page' : undefined}
            onClick={() => setView(item.key)}
            title={item.label}
          >
            <span className="iconnav-icon" aria-hidden="true">{item.icon}</span>
            <span className="iconnav-label">{item.label}</span>
          </button>
        ))}
      </nav>

      {message && <div className="alert">{message}</div>}

      {view === 'search' && (
        <>
          <article className="card quick-panel">
            <h2>⚡ Quick replies</h2>
            {quickReplies.length === 0 ? (
              <p className="subnote">
                No replies tagged “quick” yet. Add the tag <strong>quick</strong> to a reply to pin it here.
              </p>
            ) : (
              <>
                <div className="quick-chips">
                  {quickReplies.map((reply) => (
                    <button
                      key={reply._id}
                      type="button"
                      className={`quick-chip${quickOpenId === reply._id ? ' is-open' : ''}`}
                      onClick={() =>
                        setQuickOpenId((id) => (id === reply._id ? null : reply._id))
                      }
                    >
                      {reply.title}
                    </button>
                  ))}
                </div>
                {quickReplies
                  .filter((r) => r._id === quickOpenId)
                  .map((reply) => (
                    <div key={reply._id} className="list-item quick-open">
                      <pre>{reply.response}</pre>
                      <small>{reply.category} · {reply.tags.join(', ')}</small>
                      {replyActions(reply)}
                    </div>
                  ))}
              </>
            )}
          </article>

          <section className="grid-two">
          <article className="card">
            <h2>Search by error text</h2>
            <form onSubmit={handleSearch} className="form-grid">
              <label>
                Error / ticket message
                <textarea value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} rows="5" required />
              </label>
              <div className="filter-row">
                <label>
                  Category <span className="hint">(optional)</span>
                  <input
                    value={searchFilters.category}
                    onChange={(e) => setSearchFilters((f) => ({ ...f, category: e.target.value }))}
                    placeholder="e.g. Mail"
                  />
                </label>
                <label>
                  Tag <span className="hint">(optional)</span>
                  <input
                    value={searchFilters.tag}
                    onChange={(e) => setSearchFilters((f) => ({ ...f, tag: e.target.value }))}
                    placeholder="e.g. smtp"
                  />
                </label>
              </div>
              <button type="submit">Search Replies</button>
            </form>
          </article>

          <article className="card">
            <h2>Search results</h2>
            {results.length === 0 ? <p>No search results yet.</p> : (
              <div className="list">
                {results.map((reply) => (
                  <div key={reply._id} className="list-item">
                    <div className="result-head">
                      <h3>{reply.title}</h3>
                      {typeof reply.relevance === 'number' && (
                        <span className={`relevance is-${reply.matchType}`} title={
                          reply.matchType === 'semantic' ? 'Matched by meaning'
                          : reply.matchType === 'fuzzy' ? 'Approximate match'
                          : 'Keyword match'
                        }>
                          {reply.matchType === 'semantic' ? '◆ meaning · '
                            : reply.matchType === 'fuzzy' ? '≈ ' : ''}
                          {Math.round(reply.relevance * 100)}%
                        </span>
                      )}
                    </div>
                    <p><strong>Error:</strong> {reply.errorPattern}</p>
                    <pre>{reply.response}</pre>
                    <small>{reply.category} · {reply.tags.join(', ')}</small>
                    {replyActions(reply)}
                  </div>
                ))}
              </div>
            )}
          </article>
          </section>
        </>
      )}

      {view === 'new' && (
        <section className="single-col">
          <article className="card">
            <h2>{editingId ? 'Edit reply' : 'Record a new reply'}</h2>
            <form onSubmit={handleSubmit} className="form-grid">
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
              <button type="submit">{editingId ? 'Update Reply' : 'Save Reply'}</button>
              {editingId && (
                <button type="button" className="secondary" onClick={cancelEdit}>Cancel edit</button>
              )}
            </form>
          </article>
        </section>
      )}

      {view === 'library' && (
        <section className="single-col">
          <article className="card">
            <h2>Stored replies</h2>
            {replies.length === 0 ? <p>No saved replies yet.</p> : (
              <div className="list">
                {replies.map((reply) => (
                  <div key={reply._id} className="list-item">
                    <h3>{reply.title}</h3>
                    <p><strong>Error:</strong> {reply.errorPattern}</p>
                    <small>{reply.category} · {reply.tags.join(', ')}</small>
                    {replyActions(reply)}
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      )}

      {view === 'account' && (
        <section className="single-col">
          <article className="card">
            <h2>Change your password</h2>
            <p className="subnote">
              Signed in as <strong>{user.email}</strong>
            </p>
            <form onSubmit={handleChangePassword} className="form-grid">
              <label>
                Current password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                  required
                />
              </label>
              <label>
                New password
                <input
                  type="password"
                  autoComplete="new-password"
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                  required
                />
              </label>
              <label>
                Confirm new password
                <input
                  type="password"
                  autoComplete="new-password"
                  value={pwForm.confirm}
                  onChange={(e) => setPwForm((p) => ({ ...p, confirm: e.target.value }))}
                  required
                />
              </label>
              <button type="submit">Update Password</button>
            </form>
          </article>
        </section>
      )}

      {view === 'users' && canManageUsers && (
        <section className="grid-two">
          <article className="card">
            <h2>Add a user</h2>
            <form onSubmit={handleCreateUser} className="form-grid">
              <label>
                Name
                <input value={newUser.name} onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))} required />
              </label>
              <label>
                Email
                <input type="email" value={newUser.email} onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))} required />
              </label>
              <label>
                Temporary password
                <input type="text" value={newUser.password} onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))} required />
              </label>
              <label>
                Role
                <select value={newUser.role} onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value }))}>
                  <option value="tech">tech</option>
                  <option value="admin">admin</option>
                </select>
              </label>
              <button type="submit">Create User</button>
            </form>
          </article>

          <article className="card">
            <h2>Users &amp; roles</h2>
            {users.length === 0 ? <p>No users loaded.</p> : (
              <div className="list">
                {users.map((u) => {
                  const isSelf = String(u.id) === String(user.id);
                  return (
                    <div key={u.id} className="list-item">
                      <h3>{u.name} {isSelf && <small>you</small>}</h3>
                      <p>
                        <strong>{u.email}</strong>
                        {u.active === false && <span className="badge-off"> · disabled</span>}
                      </p>
                      <div className="user-controls">
                        <select
                          value={u.role}
                          disabled={isSelf}
                          title={isSelf ? 'You cannot change your own role' : 'Change role'}
                          onChange={(e) => handleChangeRole(u, e.target.value)}
                        >
                          <option value="tech">tech</option>
                          <option value="admin">admin</option>
                        </select>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => handleResetUserPassword(u)}
                          title="Set a new password for this user"
                        >
                          Reset password
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={isSelf}
                          onClick={() => handleToggleActive(u)}
                        >
                          {u.active === false ? 'Activate' : 'Deactivate'}
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={isSelf}
                          onClick={() => handleDeleteUser(u)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </section>
      )}

      {confirmDialog && (
        <div
          className="modal-overlay"
          role="presentation"
          onClick={() => setConfirmDialog(null)}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="confirm-title">{confirmDialog.title}</h2>
            <p className="subnote">{confirmDialog.message}</p>
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setConfirmDialog(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="danger"
                onClick={async () => {
                  const d = confirmDialog;
                  setConfirmDialog(null);
                  await d.onConfirm();
                }}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default App;
