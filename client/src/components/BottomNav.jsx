import { NavLink } from 'react-router-dom';
import { Home, Calendar, Ticket, User, HandHeart, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import styles from './BottomNav.module.css';

const NAV_ITEMS = {
  home: { label: 'Home', path: '/', icon: Home },
  events: { label: 'Events', path: '/events', icon: Calendar },
  ticket: { label: 'Passes', path: '/my-tickets', icon: Ticket },
  profile: { label: 'Profile', path: '/profile', icon: User },
  volunteer: { label: 'Volunteer', path: '/assignments', icon: HandHeart },
  command: { label: 'Ops', path: '/organizer/dashboard', icon: LayoutDashboard },
};

export default function BottomNav() {
  const { user, organizerUser } = useAuth();

  let navList = [NAV_ITEMS.home, NAV_ITEMS.events];
  if (user) {
    navList = [NAV_ITEMS.home, NAV_ITEMS.events, NAV_ITEMS.ticket, NAV_ITEMS.profile];
    if (user.isVolunteer) {
      navList.push(NAV_ITEMS.volunteer);
    }
  } else if (organizerUser) {
    navList = [NAV_ITEMS.home, NAV_ITEMS.events, NAV_ITEMS.command];
  }

  return (
    <nav className={styles.bottomNav} aria-label="Bottom Navigation">
      {navList.map((item) => {
        const IconComponent = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              `${styles.item}${isActive ? ` ${styles.active}` : ''}`
            }
          >
            <span className={styles.iconWrap}>
              <IconComponent size={20} strokeWidth={2} />
            </span>
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
