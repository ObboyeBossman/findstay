import {
  Banknote,
  Bell,
  Building2,
  CalendarCheck2,
  ClipboardCheck,
  FileSearch,
  Heart,
  HouseLine,
  LayoutDashboard,
  Lock,
  Search,
  Settings,
  UsersThree,
} from '../components/icons';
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
      secondarySectionLabel: 'Account',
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
          icon: UsersThree,
          requiredPermissions: ['admin.user.read'],
        },
        {
          to: '/admin/settings',
          label: 'Platform',
          shortLabel: 'Platform',
          icon: Settings,
          requiredPermissions: ['admin.setting.read'],
        },
        {
          to: '/admin/paystack',
          label: 'Paystack',
          shortLabel: 'Paystack',
          icon: Banknote,
          requiredPermissions: ['admin.setting.read'],
        },
        {
          to: '/admin/escrow',
          label: 'Escrow',
          shortLabel: 'Escrow',
          icon: Lock,
          requiredPermissions: ['admin.dashboard.read'],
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
          to: '/admin/notifications',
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
      portalName: role === 'STAFF' ? 'Staff Portal' : 'Owner Portal',
      portalBadge: role === 'STAFF' ? 'Staff' : 'Owner',
      contextLabel: orgName ?? 'Owner Workspace',
      primarySectionLabel: 'Property Management',
      secondarySectionLabel: 'Account & Team',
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
          label: 'My Properties',
          shortLabel: 'Properties',
          mobileLabel: 'Properties',
          icon: HouseLine,
          requiredPermissions: ['listing.read'],
        },
        {
          to: '/owner/bookings',
          label: 'Bookings',
          shortLabel: 'Bookings',
          mobileLabel: 'Bookings',
          icon: ClipboardCheck,
          requiredPermissions: ['booking.read'],
        },
        {
          to: '/owner/calendar',
          label: 'Calendar',
          shortLabel: 'Calendar',
          mobileLabel: 'Calendar',
          icon: CalendarCheck2,
          requiredPermissions: ['availability.read'],
        },
        {
          to: '/owner/payouts',
          label: 'Payouts',
          shortLabel: 'Payouts',
          mobileLabel: 'Payouts',
          icon: Banknote,
          requiredRoles: ['OWNER', 'STAFF'],
        },
      ],
      secondaryItems: [
        {
          to: '/owner/org',
          label: 'My Business',
          shortLabel: 'Business',
          icon: UsersThree,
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
          to: '/owner/notifications',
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
    primarySectionLabel: 'Accommodation',
    secondarySectionLabel: 'Account',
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
        shortLabel: 'Owner',
        icon: Building2,
      },
    ],
  };
}
