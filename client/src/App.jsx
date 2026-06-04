import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar.jsx';
import { SidebarWatchlist } from './components/SidebarWatchlist.jsx';
import { Skeleton } from './components/Skeleton.jsx';
import { InstallPrompt } from './components/InstallPrompt.jsx';

const Home = lazy(() => import('./pages/Home.jsx'));
const StockDetail = lazy(() => import('./pages/StockDetail.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const Learning = lazy(() => import('./pages/Learning.jsx'));

function PageFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-groww-bg">
      <Navbar />
      <div className="mx-auto flex w-full max-w-none flex-1 gap-4 px-3 py-6 md:px-6">
        <SidebarWatchlist />
        <main className="min-w-0 flex-1">
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <InstallPrompt />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="stock/:symbol" element={<StockDetail />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="learning" element={<Learning />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
