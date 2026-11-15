import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import BottomNav from './BottomNav';
import Footer from '../ui/Footer';

export default function Layout() {
  const location = useLocation();
  const isWorkspace = location.pathname.includes('/workspace') || location.pathname.includes('/wizard');

  return (
    <div className="app-layout">
      <Navbar />
      <main className="main-content">
        <Outlet />
      </main>
      {!isWorkspace && <Footer variant={location.pathname === '/' ? 'rich' : 'public'} />}
      <BottomNav />
    </div>
  );
}

