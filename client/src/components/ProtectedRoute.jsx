import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.jsx';

export function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-muted-foreground">
        Checking session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="mx-auto mt-16 max-w-md px-4">
        <Card className="border-rose-200 dark:border-rose-900/70">
          <CardHeader>
            <CardTitle className="text-center">Access denied</CardTitle>
          </CardHeader>
          <CardContent className="text-center text-sm text-muted-foreground">
            Your role (<span className="font-medium capitalize text-foreground">{user.role}</span>)
            does not have permission to access this page.
          </CardContent>
        </Card>
      </div>
    );
  }

  return children;
}
