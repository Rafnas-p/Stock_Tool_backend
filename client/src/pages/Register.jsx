import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Register() {
  const { register, isAuthed } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  if (isAuthed) return <Navigate to="/" replace />;

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setPending(true);
    try {
      await register({ email, password, name });
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Registration failed');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md glass rounded-2xl p-8">
      <h1 className="text-xl font-bold text-white">Create account</h1>
      <p className="mt-1 text-sm text-groww-muted">Save watchlist to the cloud.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-groww-muted">Name (optional)</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-groww-border bg-black/20 px-3 py-2 text-sm outline-none focus:border-groww-accent2"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-groww-muted">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-xl border border-groww-border bg-black/20 px-3 py-2 text-sm outline-none focus:border-groww-accent2"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-groww-muted">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-xl border border-groww-border bg-black/20 px-3 py-2 text-sm outline-none focus:border-groww-accent2"
          />
        </div>
        {error && <p className="text-sm text-groww-danger">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-groww-accent py-2.5 text-sm font-semibold text-black transition hover:brightness-110 disabled:opacity-50"
        >
          {pending ? 'Creating…' : 'Register'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-groww-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-groww-accent2 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
