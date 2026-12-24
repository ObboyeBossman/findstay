import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

/**
 * Entry point for "List your property". Never upgrades an account itself: signed-in guests are
 * sent to the owner onboarding step, where they can confirm or cancel.
 */
export function useBecomeHost(targetPath = '/owner') {
  const { session, canAccessOwnerPortal, canAccessAdminPortal } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const startHosting = (onBeforeAction?: () => void) => {
    onBeforeAction?.();
    if (!session) {
      navigate('/auth/sign-up?role=owner');
    } else if (canAccessOwnerPortal) {
      navigate(targetPath);
    } else if (canAccessAdminPortal) {
      navigate('/admin');
    } else {
      navigate('/become-owner', {
        state: { next: targetPath, from: `${location.pathname}${location.search}` },
      });
    }
  };

  return { startHosting };
}
