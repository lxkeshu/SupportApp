import {
  Activity,
  Award,
  BarChart3,
  LayoutDashboard,
  PlusCircle,
  SlidersHorizontal,
  Ticket as TicketIcon,
  UserCircle,
} from 'lucide-react';

export const AGENT_NAV_ITEMS = [
  { to: '/', label: 'Home / Dashboard', icon: LayoutDashboard, end: true },
  { to: '/tickets', label: 'All Tickets', icon: TicketIcon, end: true },
  { to: '/tickets/new', label: 'Create Ticket', icon: PlusCircle, end: true },
  { to: '/reviews', label: 'Reviews & Performance', icon: Award, end: true },
  { to: '/profile', label: 'My Profile', icon: UserCircle, end: true },
];

export const ADMIN_NAV_ITEMS = [
  { to: '/admin/config', label: 'Configuration', icon: SlidersHorizontal, end: true },
  { to: '/admin/agents', label: 'Agent Availability', icon: Activity, end: true },
  { to: '/admin/insights', label: 'Insights & Performance', icon: BarChart3, end: true },
];

export function getNavItems(role) {
  return role === 'admin' ? ADMIN_NAV_ITEMS : AGENT_NAV_ITEMS;
}
