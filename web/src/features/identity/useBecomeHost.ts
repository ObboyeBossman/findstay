import { getSafeErrorMessage } from '../../lib/errorMessages';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../components/ui';
import { useAuth } from './AuthContext';

/**
 * Directly transitions a user into FindStay hosting without re-asking for role selection:
 * signed-in guests are upgraded to a Property Owner workspace and routed straight to `/owner`.
 */
export function useBecomeHost(targetPath = '/owner') {
  const { session, canAccessOwnerPortal, canAccessAdminPortal, becomeOwner } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [becomingHost, setBecomingHost] = useState(false);

  const startHosting = async (onBeforeAction?: () => void) => {
    if (becomingHost) return;
    onBeforeAction?.();
    if (!session) {
      navigate('/auth/sign-up?role=owner');
      return;
    }
    if (canAccessOwnerPortal) {
      navigate(targetPath);
      return;
    }
    if (canAccessAdminPortal) {
      navigate('/admin');
      return;
    }
    setBecomingHost(true);
    try {
      await becomeOwner(session.access_token);
      showToast({
        variant: 'success',
        title: 'Owner workspace ready',
        message: 'Complete verification and publish your first stay.',
      });
      navigate(targetPath);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not activate owner workspace',
        message: getSafeErrorMessage(
          err,
          'Unable to activate owner workspace right now. Please try again.',
        ),
      });
    } finally {
      setBecomingHost(false);
    }
  };

  return { becomingHost, startHosting };
}
