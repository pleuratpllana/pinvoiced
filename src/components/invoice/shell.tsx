import { useEffect, useState, type ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { LayoutGrid, PenTool, FileText, Users, PanelsTopLeft, Settings2, PanelLeft, LogOut, UserRound, ChevronUp, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useStudio } from '@/lib/invoice/store';
import { GlobalRecordSearch } from './global-record-search';
const nav = [{ label: 'Workspace', to: '/', icon: LayoutGrid }, { label: 'Invoice Studio', to: '/studio', icon: PenTool }, { label: 'Invoices', to: '/invoices', icon: FileText }, { label: 'Clients', to: '/clients', icon: Users }, { label: 'Templates', to: '/templates', icon: PanelsTopLeft }, { label: 'Business Settings', to: '/settings', icon: Settings2 }] as const;
const SIDEBAR_COLLAPSED_STORAGE_KEY = 'pinvoiced-sidebar-collapsed';
export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true');
    } catch {
      // Keep the default expanded state when browser storage is unavailable.
    }
  }, []);
  const toggleCollapsed = () => {
    const nextCollapsed = !collapsed;
    setCollapsed(nextCollapsed);
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(nextCollapsed));
    } catch {
      // Keep the current in-memory state when browser storage is unavailable.
    }
  };
  const pathname = useRouterState({ select: s => s.location.pathname }); const active = nav.find(n => n.to === pathname); const { storageError, user, signOut } = useStudio();
  const metadataName = user?.user_metadata?.["full_name"] ?? user?.user_metadata?.["name"];
  const displayName = typeof metadataName === 'string' && metadataName.trim()
    ? metadataName.trim()
    : user?.email?.split('@')[0] || 'Profile';
  const initials = displayName.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'P';
  return <div className={`app-shell ${collapsed ? 'nav-collapsed' : ''}`}><aside className="app-nav no-print"><Link to="/" className="brand" aria-label="Pinvoiced home"><img className="brand-logo" src="/favicon.png" alt="" width="32" height="32" /><span className="brand-name">Pinvoiced</span></Link>
    <nav id="primary-navigation" aria-label="Main navigation">{nav.map(n => <Button variant="ghost" asChild key={n.to} className={`nav-item ${pathname === n.to ? 'nav-active' : ''}`}><Link to={n.to} title={collapsed ? n.label : undefined}><n.icon size={18} /><span>{n.label}</span>{pathname === n.to && <span className="nav-active-dot" />}</Link></Button>)}</nav>
    <div className="nav-bottom">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={`nav-profile-trigger ${pathname === '/profile' ? 'nav-profile-active' : ''}`} title={collapsed ? displayName : undefined} aria-label={`Account menu for ${displayName}`}>
            <span className="owner-avatar">{initials}</span>
            <span className="nav-profile-copy"><strong>{displayName}</strong><small>Front End Developer</small></span>
            <span className="nav-profile-chevrons" aria-hidden="true"><ChevronUp /><ChevronDown /></span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className={`nav-profile-menu ${collapsed ? '' : 'nav-profile-menu-expanded'}`} side={collapsed ? 'right' : 'top'} align={collapsed ? 'end' : 'start'} sideOffset={8}>
          <DropdownMenuItem asChild className="nav-profile-menu-item cursor-pointer"><Link to="/profile"><UserRound />Profile</Link></DropdownMenuItem>
          <DropdownMenuItem className="nav-profile-menu-item cursor-pointer" onSelect={() => { void signOut(); }}><LogOut />Sign Out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    </aside><div className="app-main"><header className="app-header no-print"><div className="header-leading"><Button size="icon" variant="ghost" className="nav-collapse-button" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} aria-controls="primary-navigation" aria-expanded={!collapsed} title={collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={toggleCollapsed}><PanelLeft /></Button><div className="breadcrumb"><span>Personal workspace</span><span>/</span><strong>{active?.label || (pathname === '/profile' ? 'Profile' : 'Workspace')}</strong></div></div><div className="header-search"><GlobalRecordSearch /></div><div className="header-right"><Button asChild variant="ghost" size="icon"><Link to="/settings" aria-label="Open business settings"><Settings2 /></Link></Button></div></header>{storageError && <div role="alert" className="storage-warning no-print">{storageError}</div>}{children}</div></div>;
}
