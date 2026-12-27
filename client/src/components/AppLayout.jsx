import { useState } from 'react';
import { AdminBreakMonitor } from './AdminBreakMonitor.jsx';
import { AgentAlertBanner } from './AgentAlertBanner.jsx';
import { Navbar } from './Navbar.jsx';
import { Sidebar } from './Sidebar.jsx';

export function AppLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-background text-foreground transition-colors">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar onOpenSidebar={() => setSidebarOpen(true)} />
        <AdminBreakMonitor />
        <AgentAlertBanner />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
