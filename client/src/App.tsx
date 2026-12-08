import { PERMISSIONS as P } from "@mb/shared";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout, Protected } from "./components/layout";
import AdminLogs from "./pages/admin/Logs";
import AdminRoles from "./pages/admin/Roles";
import AdminUsers from "./pages/admin/Users";
import Book from "./pages/Book";
import Catalog from "./pages/Catalog";
import Login from "./pages/Login";
import MyBookings from "./pages/MyBookings";
import StaffBookings from "./pages/staff/Bookings";
import StaffDashboard from "./pages/staff/Dashboard";
import MasterLayout from "./pages/staff/MasterLayout";
import { Categories, Resources, Services } from "./pages/staff/MasterLists";
import Schedules from "./pages/staff/Schedules";
import SettingsPage from "./pages/staff/Settings";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Layout />}>
        <Route index element={<Catalog />} />
        <Route path="book/:serviceId" element={<Protected><Book /></Protected>} />
        <Route path="bookings" element={<Protected><MyBookings /></Protected>} />

        <Route path="staff" element={<Protected perm={P.DASHBOARD_VIEW}><StaffDashboard /></Protected>} />
        <Route path="staff/bookings" element={<Protected perm={P.BOOKING_MANAGE}><StaffBookings /></Protected>} />
        <Route path="staff/master" element={<Protected perm={P.MASTER_MANAGE}><MasterLayout /></Protected>}>
          <Route index element={<Navigate to="settings" replace />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="categories" element={<Categories />} />
          <Route path="services" element={<Services />} />
          <Route path="resources" element={<Resources />} />
          <Route path="schedules" element={<Schedules />} />
        </Route>

        <Route path="admin/users" element={<Protected perm={P.USER_MANAGE}><AdminUsers /></Protected>} />
        <Route path="admin/roles" element={<Protected perm={P.ROLE_MANAGE}><AdminRoles /></Protected>} />
        <Route path="admin/logs" element={<Protected perm={P.LOG_VIEW}><AdminLogs /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
