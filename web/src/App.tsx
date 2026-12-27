import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { FullScreenLoader, RouteChangeLoaderWatcher } from './components/FullScreenLoader';
import { useRouteLoadingGate } from './components/routeLoaderStore';
import { ToastProvider } from './components/ui';
import { AccessDeniedState } from './features/identity/AccessDeniedState';
import { RequireAccess } from './features/identity/AccessGuards';
import { AuthProvider, useAuth } from './features/identity/AuthContext';

const AuthFlowPage = lazy(() =>
  import('./features/identity/AuthFlowPage').then((m) => ({ default: m.AuthFlowPage })),
);
const VerifyEmailPage = lazy(() =>
  import('./features/identity/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('./features/identity/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const AuthCallbackPage = lazy(() =>
  import('./features/identity/AuthCallbackPage').then((m) => ({ default: m.AuthCallbackPage })),
);
const ProfilePage = lazy(() =>
  import('./features/identity/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);

const BecomeOwnerPage = lazy(() =>
  import('./features/identity/BecomeOwnerPage').then((m) => ({ default: m.BecomeOwnerPage })),
);

const AdminLayout = lazy(() =>
  import('./layouts/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
const OwnerLayout = lazy(() =>
  import('./layouts/OwnerLayout').then((m) => ({ default: m.OwnerLayout })),
);

const AdminDashboardPage = lazy(() =>
  import('./features/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminSignInPage = lazy(() =>
  import('./features/admin/AdminSignInPage').then((m) => ({ default: m.AdminSignInPage })),
);
const AdminReviewsPage = lazy(() =>
  import('./features/admin/AdminReviewsPage').then((m) => ({ default: m.AdminReviewsPage })),
);
const AdminSettingsPage = lazy(() =>
  import('./features/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })),
);
const AdminPaystackPage = lazy(() =>
  import('./features/admin/AdminPaystackPage').then((m) => ({ default: m.AdminPaystackPage })),
);
const AdminEscrowPage = lazy(() =>
  import('./features/admin/AdminEscrowPage').then((m) => ({ default: m.AdminEscrowPage })),
);
const AdminUsersPage = lazy(() =>
  import('./features/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
);
const AdminAuditLogPage = lazy(() =>
  import('./features/audit/AdminAuditLogPage').then((m) => ({ default: m.AdminAuditLogPage })),
);

const OwnerCalendarPage = lazy(() =>
  import('./features/availability/OwnerCalendarPage').then((m) => ({
    default: m.OwnerCalendarPage,
  })),
);
const OwnerBookingsPage = lazy(() =>
  import('./features/booking/OwnerBookingsPage').then((m) => ({
    default: m.OwnerBookingsPage,
  })),
);
const NotificationsPage = lazy(() =>
  import('./features/notification/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);
const PaymentCallbackPage = lazy(() =>
  import('./features/payment/PaymentCallbackPage').then((m) => ({
    default: m.PaymentCallbackPage,
  })),
);
const OwnerListingsPage = lazy(() =>
  import('./features/listing/OwnerListingsPage').then((m) => ({ default: m.OwnerListingsPage })),
);
const PropertyDetailPage = lazy(() =>
  import('./features/listing/PropertyDetailPage').then((m) => ({
    default: m.PropertyDetailPage,
  })),
);
const PropertySetupJourneyPage = lazy(() =>
  import('./features/listing/PropertySetupJourneyPage').then((m) => ({
    default: m.PropertySetupJourneyPage,
  })),
);
const InviteAcceptancePage = lazy(() =>
  import('./features/organization/InviteAcceptancePage').then((m) => ({
    default: m.InviteAcceptancePage,
  })),
);
const OwnerOrganizationPage = lazy(() =>
  import('./features/organization/OwnerOrganizationPage').then((m) => ({
    default: m.OwnerOrganizationPage,
  })),
);
const OwnerPayoutsPage = lazy(() =>
  import('./features/payout/OwnerPayoutsPage').then((m) => ({
    default: m.OwnerPayoutsPage,
  })),
);
const OwnerVerificationPage = lazy(() =>
  import('./features/verification/OwnerVerificationPage').then((m) => ({
    default: m.OwnerVerificationPage,
  })),
);
const PrivacyNoticePage = lazy(() =>
  import('./features/verification/PrivacyNoticePage').then((m) => ({
    default: m.PrivacyNoticePage,
  })),
);

const GuestHomePage = lazy(() =>
  import('./pages/GuestHomePage').then((m) => ({ default: m.GuestHomePage })),
);
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const AllStaysPage = lazy(() =>
  import('./pages/AllStaysPage').then((m) => ({ default: m.AllStaysPage })),
);
const WishlistsPage = lazy(() =>
  import('./pages/WishlistsPage').then((m) => ({ default: m.WishlistsPage })),
);
const GuestBookingsPage = lazy(() =>
  import('./pages/GuestBookingsPage').then((m) => ({ default: m.GuestBookingsPage })),
);
const OwnerAreaPage = lazy(() =>
  import('./pages/OwnerAreaPage').then((m) => ({ default: m.OwnerAreaPage })),
);
const AdminAreaPage = lazy(() =>
  import('./pages/AdminAreaPage').then((m) => ({ default: m.AdminAreaPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

function isProtectedRoute(pathname: string): boolean {
  if (pathname.startsWith('/owner/invitations')) return false;
  return (
    pathname === '/owner' ||
    pathname.startsWith('/owner/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/profile' ||
    pathname === '/become-owner' ||
    pathname === '/notifications'
  );
}

/**
 * Only gate the global loader on protected routes so public & auth pages
 * (`/`, `/stays`, `/auth/*`, `/welcome`) render immediately without blocking.
 */
const AuthLoaderBridge: React.FC = () => {
  const { loading } = useAuth();
  const { pathname } = useLocation();
  useRouteLoadingGate(loading && isProtectedRoute(pathname));
  return null;
};

/**
 * The FindStay starter shell (S1-01-T5) + responsive Owner/Admin portal shells
 * (S1-03-T3, S1-03-T4) + global ToastProvider (S1-03-T5) + role- and
 * permission-aware route guards (S1-06-T4).
 */
export const App: React.FC = () => (
  <ToastProvider>
    <AuthProvider>
      <BrowserRouter>
        <RouteChangeLoaderWatcher />
        <AuthLoaderBridge />
        <FullScreenLoader />
        <Suspense fallback={null}>
          <Routes>
            <Route path="/auth" element={<Navigate to="/auth/sign-in" replace />} />
            <Route
              path="/auth/sign-in"
              element={<AuthFlowPage key="sign-in" defaultIntent="sign-in" />}
            />
            <Route
              path="/auth/sign-up"
              element={<AuthFlowPage key="sign-up" defaultIntent="sign-up" />}
            />
            <Route path="/auth/verify" element={<VerifyEmailPage />} />
            <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/welcome" element={<LandingPage />} />
            <Route path="/landing" element={<Navigate to="/welcome" replace />} />
            <Route path="/owner/invitations" element={<InviteAcceptancePage />} />
            <Route path="/owner/invitations/:token" element={<InviteAcceptancePage />} />

            <Route element={<AppLayout />}>
              <Route path="/" element={<GuestHomePage />} />
              <Route path="/stays" element={<AllStaysPage />} />
              <Route path="/stays/:place" element={<AllStaysPage />} />
              <Route path="/wishlists" element={<WishlistsPage />} />
              <Route path="/bookings" element={<GuestBookingsPage />} />
              <Route path="/properties/:propertyId" element={<PropertyDetailPage />} />
              <Route path="/privacy" element={<PrivacyNoticePage />} />
              <Route
                path="/profile"
                element={
                  <RequireAccess areaName="My Profile">
                    <ProfilePage />
                  </RequireAccess>
                }
              />
              <Route
                path="/become-owner"
                element={
                  <RequireAccess areaName="Owner setup">
                    <BecomeOwnerPage />
                  </RequireAccess>
                }
              />
              <Route
                path="/notifications"
                element={
                  <RequireAccess
                    requiredPermissions={['notification.read']}
                    areaName="Notifications"
                  >
                    <NotificationsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="/payments/callback"
                element={
                  <RequireAccess areaName="Payment Verification">
                    <PaymentCallbackPage />
                  </RequireAccess>
                }
              />
              <Route path="/access-denied" element={<AccessDeniedState />} />
              <Route path="/auth/*" element={<Navigate to="/auth/sign-in" replace />} />
            </Route>

            <Route
              path="/owner"
              element={
                <RequireAccess
                  requiredRoles={['OWNER', 'STAFF']}
                  areaName="Owner Portal"
                  deniedReason="The Owner Portal is only available to registered property owners and authorised property staff."
                  standalone
                >
                  <OwnerLayout />
                </RequireAccess>
              }
            >
              <Route index element={<OwnerAreaPage />} />
              <Route
                path="listings"
                element={
                  <RequireAccess
                    requiredPermissions={['listing.read']}
                    areaName="Owner Listings"
                  >
                    <OwnerListingsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="listings/setup"
                element={
                  <RequireAccess
                    requiredPermissions={['listing.write']}
                    areaName="Property Setup"
                  >
                    <PropertySetupJourneyPage />
                  </RequireAccess>
                }
              />
              <Route
                path="listings/new"
                element={
                  <RequireAccess
                    requiredPermissions={['listing.write']}
                    areaName="Property Setup"
                  >
                    <PropertySetupJourneyPage />
                  </RequireAccess>
                }
              />
              <Route
                path="listings/:propertyId"
                element={
                  <RequireAccess
                    requiredPermissions={['listing.read']}
                    areaName="Property Details"
                  >
                    <PropertyDetailPage ownerMode />
                  </RequireAccess>
                }
              />
              <Route
                path="listings/:propertyId/edit"
                element={
                  <RequireAccess
                    requiredPermissions={['listing.read']}
                    areaName="Property Setup"
                  >
                    <PropertySetupJourneyPage />
                  </RequireAccess>
                }
              />
              <Route
                path="listings/:propertyId/calendar"
                element={
                  <RequireAccess
                    requiredPermissions={['availability.read']}
                    areaName="Availability Calendar"
                  >
                    <OwnerCalendarPage />
                  </RequireAccess>
                }
              />
              <Route
                path="listings/*"
                element={<Navigate to="/owner/listings" replace />}
              />
              <Route
                path="payouts"
                element={
                  <RequireAccess
                    requiredRoles={['OWNER', 'STAFF']}
                    areaName="Owner Payouts"
                  >
                    <OwnerPayoutsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="verification/*"
                element={
                  <RequireAccess
                    requiredPermissions={['verification.read']}
                    areaName="Owner Verification"
                    deniedReason="Only property owners can view or submit identity and property verification documents."
                  >
                    <OwnerVerificationPage />
                  </RequireAccess>
                }
              />
              <Route
                path="bookings/*"
                element={
                  <RequireAccess
                    requiredPermissions={['booking.read']}
                    areaName="Owner Bookings"
                  >
                    <OwnerBookingsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="calendar/*"
                element={
                  <RequireAccess
                    requiredPermissions={['availability.read']}
                    areaName="Availability Calendar"
                  >
                    <OwnerCalendarPage />
                  </RequireAccess>
                }
              />
              <Route
                path="org/*"
                element={
                  <RequireAccess
                    requiredPermissions={['org.staff.manage']}
                    areaName="My Business"
                    deniedReason="Only property owners with team management permissions can manage owner profile details and team invitations."
                  >
                    <OwnerOrganizationPage />
                  </RequireAccess>
                }
              />
              <Route
                path="notifications"
                element={
                  <RequireAccess
                    requiredPermissions={['notification.read']}
                    areaName="Owner Notifications"
                  >
                    <NotificationsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings"
                element={
                  <RequireAccess areaName="Owner Settings">
                    <ProfilePage />
                  </RequireAccess>
                }
              />
              <Route path="*" element={<OwnerAreaPage />} />
            </Route>

            <Route
              path="/admin"
              element={
                <RequireAccess
                  requiredRoles={['ADMIN']}
                  areaName="Admin Portal"
                  deniedReason="The Admin Portal is restricted to FindStay platform administrators."
                  standalone
                  unauthorizedFallback={<AdminSignInPage />}
                >
                  <AdminLayout />
                </RequireAccess>
              }
            >
              <Route
                index
                element={
                  <RequireAccess
                    requiredPermissions={['admin.dashboard.read']}
                    areaName="Admin Dashboard"
                  >
                    <AdminDashboardPage />
                  </RequireAccess>
                }
              />
              <Route
                path="reviews/*"
                element={
                  <RequireAccess
                    requiredPermissions={['admin.review.read']}
                    areaName="Admin Review Queue"
                  >
                    <AdminReviewsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="approvals/*"
                element={<Navigate to="/admin/reviews" replace />}
              />
              <Route
                path="notifications"
                element={
                  <RequireAccess
                    requiredPermissions={['notification.read']}
                    areaName="Admin Notifications"
                  >
                    <NotificationsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="account"
                element={
                  <RequireAccess areaName="Account Settings">
                    <ProfilePage />
                  </RequireAccess>
                }
              />
              <Route
                path="users/*"
                element={
                  <RequireAccess
                    requiredPermissions={['admin.user.read']}
                    areaName="User Management"
                  >
                    <AdminUsersPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings/*"
                element={
                  <RequireAccess
                    requiredPermissions={['admin.setting.read']}
                    areaName="Platform Settings"
                  >
                    <AdminSettingsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="paystack/*"
                element={
                  <RequireAccess
                    requiredPermissions={['admin.setting.read']}
                    areaName="Paystack Payments"
                  >
                    <AdminPaystackPage />
                  </RequireAccess>
                }
              />
              <Route
                path="escrow/*"
                element={
                  <RequireAccess
                    requiredPermissions={['admin.dashboard.read']}
                    areaName="Money & Escrow"
                  >
                    <AdminEscrowPage />
                  </RequireAccess>
                }
              />
              <Route
                path="audit/*"
                element={
                  <RequireAccess
                    requiredPermissions={['admin.audit.read']}
                    areaName="Audit Log"
                  >
                    <AdminAuditLogPage />
                  </RequireAccess>
                }
              />
              <Route path="*" element={<AdminAreaPage />} />
            </Route>

            <Route element={<AppLayout />}>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  </ToastProvider>
);

export default App;
