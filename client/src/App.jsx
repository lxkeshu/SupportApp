import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout.jsx';
import { Navbar } from './components/Navbar.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { useAuth } from './hooks/useAuth.js';
import { AdminAgentsPage } from './pages/AdminAgentsPage.jsx';
import { AdminConfigPage } from './pages/AdminConfigPage.jsx';
import { AdminInsightsPage } from './pages/AdminInsightsPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { NewTicketPage } from './pages/NewTicketPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ReviewsPage } from './pages/ReviewsPage.jsx';
import { TicketDetailPage } from './pages/TicketDetailPage.jsx';
import { TicketsPage } from './pages/TicketsPage.jsx';

function PublicLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      <Navbar />
      <main>
        <Outlet />
      </main>
    </div>
  );
}

function RoleHome() {
  const { user } = useAuth();
  if (user?.role === 'admin') {
    return <Navigate to="/admin/insights" replace />;
  }
  return <DashboardPage />;
}

export function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <NotificationProvider>
            <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout>
                    <Outlet />
                  </AppLayout>
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<RoleHome />} />

              {/* Agent-only pages */}
              <Route
                path="/tickets"
                element={
                  <ProtectedRoute roles={['agent']}>
                    <TicketsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tickets/new"
                element={
                  <ProtectedRoute roles={['agent']}>
                    <NewTicketPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tickets/:id"
                element={
                  <ProtectedRoute roles={['agent']}>
                    <TicketDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reviews"
                element={
                  <ProtectedRoute roles={['agent']}>
                    <ReviewsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute roles={['agent']}>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Admin-only 3 pages */}
              <Route
                path="/admin/config"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminConfigPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/agents"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminAgentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/insights"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminInsightsPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </NotificationProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
