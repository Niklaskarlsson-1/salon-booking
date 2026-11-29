import { NavLink, Outlet } from 'react-router-dom';

export function AdminLayout() {
  return (
    <div className="page wide admin">
      <nav className="tabs" aria-label="Admin">
        <NavLink to="/admin" end>
          Översikt
        </NavLink>
        <NavLink to="/admin/schema">Schema</NavLink>
        <NavLink to="/admin/tjanster">Tjänster</NavLink>
        <NavLink to="/admin/personal">Personal</NavLink>
      </nav>
      <Outlet />
    </div>
  );
}
