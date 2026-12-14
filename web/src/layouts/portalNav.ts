import {
  Bell,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileSearch,
  Heart,
  LayoutDashboard,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { PortalNavItem } from '../components/PortalShell';
import type { PlatformRole, SessionContext } from '../features/identity';

export interface UnifiedPortalConfig {
  portalName: string;
  portalBadge: string;
  contextLabel?: string;
  primarySectionLabel: string;
  secondarySectionLabel: string;
  navItems: PortalNavItem[];
  secondaryItems: PortalNavItem[];
}

/**
 * Single unified slim-rail navigation builder used across `AppLayout`, `OwnerLayout`,
 * and `AdminLayout` so signed-in users keep the exact same icon rail across every
 * page. Settings & Profile lives pinned at the bottom of the rail (and in the
 * top-right `A ⌄` account menu).
 */
export function buildUnifiedPortalConfig(params: {
  role: PlatformRole | null;
  canAccessOwnerPortal: boolean;
  canAccessAdminPortal: boolean;
  sessionContext: SessionContext | null;
}): UnifiedPortalConfig {
  const { role, canAccessOwnerPortal, canAccessAdminPortal, sessionContext } = params;
  const orgName = sessionContext?.memberships[0]?.organizationName;

  if (canAccessAdminPortal) {
    return {
      portalName: 'Admin Portal',
      portalBadge: 'Admin',
      contextLabel: 'Platform Governance',
      primarySectionLabel: 'Administration',
      secondarySectionLabel: 'Marketplace',
      navItems: [
        {
          to: '/admin',
          label: 'Dashboard',
          shortLabel: 'Home',
          icon: LayoutDashboard,
          end: true,
          requiredPermissions: ['admin.dashboard.read'],
        },
        {
          to: '/admin/reviews',
          label: 'Review Queue',
          shortLabel: 'Reviews',
          icon: ClipboardCheck,
          requiredPermissions: ['admin.review.read'],
        },
        {
          to: '/admin/users',
          label: 'Users',
          shortLabel: 'Users',
          icon: Users,
          requiredPermissions: ['admin.user.read'],
        },
        {
          to: '/admin/settings',
          label: 'Platform Settings',
          shortLabel: 'Settings',
          icon: Settings,
          requiredPermissions: ['admin.setting.read'],
        },
        {
          to: '/admin/audit',
          label: 'Audit Log',
          shortLabel: 'Audit',
          icon: FileSearch,
          requiredPermissions: ['admin.audit.read'],
        },
      ],
      secondaryItems: [
        {
          to: '/',
          label: 'Explore',
          shortLabel: 'Explore',
          icon: Search,
          end: true,
        },
        {
          to: '/notifications',
          label: 'Notifications',
          shortLabel: 'Alerts',
          icon: Bell,
          requiredPermissions: ['notification.read'],
        },
      ],
    };
  }

  if (canAccessOwnerPortal) {
    return {
      portalName: 'Owner Portal',
      portalBadge: role === 'STAFF' ? 'Staff' : 'Owner',
      contextLabel: orgName ?? 'Owner Workspace',
      primarySectionLabel: 'Main',
      secondarySectionLabel: 'Marketplace',
      navItems: [
        {
          to: '/owner',
          label: 'Overview',
          shortLabel: 'Overview',
          mobileLabel: 'Home',
          icon: LayoutDashboard,
          end: true,
          requiredRoles: ['OWNER', 'STAFF'],
        },
        {
          to: '/owner/listings',
          label: 'My Listings',
          shortLabel: 'Listings',
          mobileLabel: 'Stays',
          icon: Building2,
          requiredPermissions: ['listing.read'],
        },
        {
          to: '/owner/calendar',
          label: 'Availability',
          shortLabel: 'Calendar',
          mobileLabel: 'Dates',
          icon: CalendarDays,
          requiredPermissions: ['availability.read'],
        },
        {
          to: '/owner/verification',
          label: 'Verification',
          shortLabel: 'Verification',
          mobileLabel: 'Verify',
          icon: ShieldCheck,
          requiredPermissions: ['verification.read'],
        },
      ],
      secondaryItems: [
        {
          to: '/owner/org',
          label: 'Team & Org',
          shortLabel: 'Team',
          icon: Users,
          requiredPermissions: ['org.staff.manage'],
        },
        {
          to: '/',
          label: 'Explore',
          shortLabel: 'Explore',
          icon: Search,
          end: true,
        },
        {
          to: '/wishlists',
          label: 'Wishlists',
          shortLabel: 'Saved',
          icon: Heart,
        },
        {
          to: '/notifications',
          label: 'Notifications',
          shortLabel: 'Alerts',
          icon: Bell,
          requiredPermissions: ['notification.read'],
        },
      ],
    };
  }

  return {
    portalName: 'Guest Portal',
    portalBadge: 'Guest',
    contextLabel: 'Personal Account',
    primarySectionLabel: 'Main',
    secondarySectionLabel: 'Hosting',
    navItems: [
      {
        to: '/',
        label: 'Explore',
        shortLabel: 'Explore',
        icon: Search,
        end: true,
      },
      {
        to: '/wishlists',
        label: 'Wishlists',
        shortLabel: 'Saved',
        icon: Heart,
      },
      {
        to: '/notifications',
        label: 'Notifications',
        shortLabel: 'Alerts',
        icon: Bell,
        requiredPermissions: ['notification.read'],
      },
    ],
    secondaryItems: [
      {
        to: '/profile?tab=organisation',
        label: 'List Your Property',
        shortLabel: 'Host',
        icon: Building2,
      },
    ],
  };
}
