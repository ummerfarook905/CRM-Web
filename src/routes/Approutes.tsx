import {
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { useAppSelector } from "../app/Hooks";

import Login from "../views/auth/Login";
import PrivacyPolicy from "../views/auth/PrivacyPolicy";

import AdminLayout from "../layouts/AdminLayout";
import ManagerLayout from "../layouts/ManagerLayout";

import AdminDashboard from "../views/admin/AdminDashboard";
import ManagerDashboard from "../views/manager/ManagerDashboard";
import ManagerEmployees from "../views/manager/ManagerEmployees";

import CustomerManagement from "../views/admin/CustomerManagement";

import Unauthorized from "../views/errors/Unauthorized";

import ProtectedRoute from "../components/ProtectedRoute";

import EnquiryManagement from "../views/admin/EnquiryManagement";
import ServiceManagement from "../views/admin/ServiceManagement";
import WorkAssignment from "../views/manager/WorkAssignment";
import WorkMonitoring from "../views/manager/WorkMonitoring";
import ServiceReportReviews from "../views/shared/ServiceReportReviews";
import Employees from "../views/admin/Employees";
import Attendance from "../views/admin/Attendance";
import WorkingCalendar from "../views/admin/WorkingCalendar";
import OvertimeRequests from "../views/shared/OvertimeRequests";
import EnquiryManagement1 from "../views/manager/EnquiryManagement1";
import ClientDirectory from "../views/manager/ClientDirectory";
import ServiceManagement1 from "../views/manager/ServiceManagement1";
import Expenses from "../views/shared/Expenses";
import EmployeeLayout from "../layouts/EmployeeLayout";
import LeaveApplications from "../views/shared/LeaveApplications";
import LeaveReviews from "../views/shared/LeaveReviews";
import BillingManagement from "../views/shared/BillingManagement";
import ProductManagement from "../views/shared/ProductManagement";
import WorkTransfers from "../views/shared/WorkTransfers";
import OfficeTasks from "../views/shared/OfficeTasks";
import EarlyCheckIn from "../views/shared/EarlyCheckIn";


export default function AppRoutes() {
  const { isAuthenticated, user } = useAppSelector(
    (state) => state.auth
  );

  const getDefaultRoute = () => {
    if (!isAuthenticated || !user) {
      return "/login";
    }

    if (user.role === "admin" || user.role === "super_admin") {
      return "/admin/dashboard";
    }

    if (user.role === "manager") {
      return "/manager/dashboard";
    }

    if (user.role === "employee") return "/expenses";

    return "/login";
  };

  return (
    <Routes>
      {/* ========================= */}
      {/* LOGIN */}
      {/* ========================= */}

      <Route
        path="/login"
        element={
          isAuthenticated && user ? (
            <Navigate
              to={getDefaultRoute()}
              replace
            />
          ) : (
            <Login />
          )
        }
      />

      <Route path="/privacy" element={<PrivacyPolicy />} />

      {/* ========================= */}
      {/* ADMIN */}
      {/* ========================= */}

      <Route
        element={
          <ProtectedRoute allowedRole={["admin", "super_admin", "manager"]} />
        }
      >
        <Route
          path="/admin"
          element={<AdminLayout />}
        >
          <Route
            index
            element={
              <Navigate
                to="dashboard"
                replace
              />
            }
          />

          <Route
            path="dashboard"
            element={<AdminDashboard />}
          />

          {/* Future admin pages */}
          <Route
            path="customers"
            element={<CustomerManagement />}
          />

          <Route
            path="Enquiries"
            element={<EnquiryManagement />}
          />

          <Route
            path="Services"
            element={<ServiceManagement />}
          />
          <Route path="Products" element={<ProductManagement />} />

          <Route
            path="Employees"
            element={<Employees />}
          />

          <Route
            path="Attendance"
            element={<Attendance />}
          />

          <Route
            path="WorkingCalendar"
            element={<WorkingCalendar />}
          />

          <Route
            path="Overtime"
            element={<OvertimeRequests />}
          />

          <Route
            path="WorkMonitoring"
            element={<WorkMonitoring />}
          />

          <Route
            path="WorkVerification"
            element={<ServiceReportReviews />}
          />

          <Route path="Expenses" element={<Expenses review />} />
          <Route path="LeaveApplications" element={<LeaveReviews />} />
          <Route path="WorkTransfers" element={<WorkTransfers />} />

          <Route path="Billing" element={<BillingManagement />} />
          <Route path="OfficeWork" element={<OfficeTasks />} />
          <Route path="EarlyCheckIn" element={<EarlyCheckIn />} />

        </Route>
      </Route>

      {/* ========================= */}
      {/* MANAGER */}
      {/* ========================= */}

      <Route
        element={
          <ProtectedRoute allowedRole="manager" />
        }
      >
        <Route
          path="/manager"
          element={<ManagerLayout />}
        >
          <Route
            index
            element={
              <Navigate
                to="dashboard"
                replace
              />
            }
          />

          <Route
            path="dashboard"
            element={<ManagerDashboard />}
          />

          {/* Future manager pages */}
          <Route
            path="WorkAssignment"
            element={<WorkAssignment />}
          />

          <Route path="Employees" element={<ManagerEmployees />} />

          <Route path="Attendance" element={<Attendance />} />

          <Route
            path="WorkMonitoring"
            element={<WorkMonitoring />}
          />

          <Route
            path="WorkVerification"
            element={<ServiceReportReviews />}
          />

          <Route
            path="Overtime1"
            element={<OvertimeRequests />}
          />

          <Route
            path="Enquiries1"
            element={<EnquiryManagement1 />}
          />

          <Route
            path="Client Directory"
            element={<ClientDirectory />}
          />

          <Route
            path="ServiceManagement"
            element={<ServiceManagement1 />}
          />
          <Route path="Products" element={<ProductManagement />} />

          <Route path="Expenses" element={<Expenses review />} />
          <Route path="LeaveApplications" element={<LeaveReviews />} />
          <Route path="WorkTransfers" element={<WorkTransfers />} />
          <Route path="ApplyLeave" element={<LeaveApplications audience="manager" />} />

          <Route path="WorkingCalendar" element={<WorkingCalendar />} />

          <Route path="Billing" element={<BillingManagement />} />
          <Route path="OfficeWork" element={<OfficeTasks />} />
          <Route path="EarlyCheckIn" element={<EarlyCheckIn />} />

        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRole="employee" />}>
        <Route path="/" element={<EmployeeLayout />}>
          <Route path="expenses" element={<Expenses />} />
          <Route path="leave-applications" element={<LeaveApplications />} />
          <Route path="working-calendar" element={<WorkingCalendar />} />
          <Route path="billing" element={<BillingManagement />} />
          <Route path="office-work" element={<OfficeTasks />} />
          <Route path="early-check-in" element={<EarlyCheckIn />} />
        </Route>
      </Route>

      {/* ========================= */}
      {/* UNAUTHORIZED */}
      {/* ========================= */}

      <Route
        path="/unauthorized"
        element={<Unauthorized />}
      />

      {/* ========================= */}
      {/* ROOT */}
      {/* ========================= */}

      <Route
        path="/"
        element={
          <Navigate
            to={getDefaultRoute()}
            replace
          />
        }
      />

      {/* ========================= */}
      {/* 404 */}
      {/* ========================= */}

      <Route
        path="*"
        element={
          <Navigate
            to={getDefaultRoute()}
            replace
          />
        }
      />
    </Routes>
  );
}
