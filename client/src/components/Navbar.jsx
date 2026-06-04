import { Link, NavLink } from 'react-router-dom';
import { SearchBar } from './SearchBar.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const linkCls = ({ isActive }) =>
  `rounded-xl px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-white/10 text-white' : 'text-groww-muted hover:bg-white/5 hover:text-white'
  }`;

export function Navbar() {
  const { isAuthed, user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-groww-border/80 bg-groww-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="flex items-center gap-4">
          <Link to="/" className="text-lg font-bold tracking-tight text-white">
            Stock<span className="text-groww-accent">Tool</span>
          </Link>
          <nav className="hidden items-center gap-1 sm:flex">
            <NavLink to="/" className={linkCls} end>
              Dashboard
            </NavLink>
            <NavLink to="/learning" className={linkCls}>
              Learning
            </NavLink>
          </nav>
        </div>
        <div className="flex flex-1 flex-col gap-3 md:flex-row md:items-center md:justify-end">
          <SearchBar />
          <div className="flex items-center justify-end gap-2">
            {isAuthed ? (
              <>
                <span className="hidden text-xs text-groww-muted md:inline">{user?.email}</span>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-xl border border-groww-border px-3 py-2 text-sm text-white transition hover:bg-white/5"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-3 py-2 text-sm font-medium text-groww-muted transition hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-groww-accent2 px-3 py-2 text-sm font-semibold text-white shadow-glass transition hover:brightness-110"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
