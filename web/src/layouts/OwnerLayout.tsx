import React from 'react';
import { PortalShell } from '../components/PortalShell';
import { useAuth } from '../features/identity';
import { buildUnifiedPortalConfig } from './portalNav';

/**
 * Responsive Owner Portal layout shell (S1-03-T3, S1-06-T4).
 * Shares the unified signed-in sidebar configuration so navigation stays
 * identical across Owner, Marketplace, Notifications, and Profile routes.
 */
export const OwnerLayout: React.FC = () => {
  const { role, canAccessOwnerPortal, canAccessAdminPortal, sessionContext } = useAuth();
  const config = buildUnifiedPortalConfig({
    role,
    canAccessOwnerPortal,
    canAccessAdminPortal,
    sessionContext,
  });

  return <PortalShell {...config} />;
};
