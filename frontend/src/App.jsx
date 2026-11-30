import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ReportsPage from './pages/ReportsPage';
import AuditLogPage from './pages/AuditLogPage';
import AIEntryPage from './pages/AIEntryPage';
import ProductsPage from './pages/ProductsPage';
import CustomersPage from './pages/CustomersPage';
import SalesPage from './pages/SalesPage';
import SuppliersPage from './pages/SuppliersPage';
import { authStorage, getRoleName, homePathFor, isOwnerUser } from './api/client';
import './App.css';

/**
 * Protected Route Guard.
 *
 * By default only Owners get through, which is what the dashboard, reports
 * and audit log have always required. Pass `allow` to open a route to other
 * roles: the AI entry page is also open to staff, because staff work the
 * counter and record sales.
 */
function ProtectedRoute({ children, allow = ['owner'] }) {
  const token = authStorage.getToken();
  const user = authStorage.getUser();

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const roleName = getRoleName(user);
  const allowed = allow.map((name) => name.toLowerCase());
  const hasAccess = isOwnerUser(user) || allowed.includes(roleName);

  if (!hasAccess) {
    return (
      <div className="state-box" style={{ marginTop: '4rem' }}>
        <h2 style={{ color: 'var(--danger)', marginBottom: '0.5rem' }}>Access Restricted (403 Forbidden)</h2>
        <p>
          This page requires {allowed.map((r) => r[0].toUpperCase() + r.slice(1)).join(' or ')}{' '}
          permissions.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', marginTop: '1rem' }}>
          <button onClick={() => (window.location.href = homePathFor(user))} className="btn btn-primary">
            Back to my pages
          </button>
          <button
            onClick={() => {
              authStorage.clearAuth();
              window.location.href = '/login';
            }}
            className="btn btn-secondary"
          >
            Log in as another user
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <Navbar />
      <main className="page-content">{children}</main>
    </div>
  );
}

/** Send each signed-in user to the landing page their role can open. */
function HomeRedirect() {
  if (!authStorage.getToken()) return <Navigate to="/login" replace />;
  return <Navigate to={homePathFor(authStorage.getUser())} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/reports"
          element={
            <ProtectedRoute>
              <ReportsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/audit"
          element={
            <ProtectedRoute>
              <AuditLogPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/ai"
          element={
            <ProtectedRoute allow={['owner', 'staff']}>
              <AIEntryPage />
            </ProtectedRoute>
          }
        />

        {/* Management pages. Staff work the counter, so they can record a
            sale, a customer, a product and a supplier without an owner. */}
        <Route
          path="/products"
          element={
            <ProtectedRoute allow={['owner', 'staff']}>
              <ProductsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/customers"
          element={
            <ProtectedRoute allow={['owner', 'staff']}>
              <CustomersPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/sales"
          element={
            <ProtectedRoute allow={['owner', 'staff']}>
              <SalesPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/suppliers"
          element={
            <ProtectedRoute allow={['owner', 'staff']}>
              <SuppliersPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
