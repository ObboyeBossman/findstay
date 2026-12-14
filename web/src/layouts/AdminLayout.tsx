import React from 'react';
import { PortalShell } from '../components/PortalShell';
import { useAuth } from '../features/identity';
import { buildUnifiedPortalConfig } from './portalNav';

/**
 * Responsive Admin Portal layout shell (S1-03-T4, S1-06-T4).
 * Shares the unified signed-in sidebar configuration so navigation stays
 * identical across Admin, Marketplace, Notifications, and Profile routes.
 */
export const AdminLayout: React.FC = () => {
  const { role, canAccessOwnerPortal, canAccessAdminPortal, sessionContext } = useAuth();
  const config = buildUnifiedPortalConfig({
    role,
    canAccessOwnerPortal,
    canAccessAdminPortal,
    sessionContext,
  });

  return <PortalShell {...config} />;
};
