package com.findstay.notification.internal;

import com.findstay.identity.api.AdminUserView;
import com.findstay.identity.api.IdentityAdminApi;
import com.findstay.notification.api.NotificationRequest;
import com.findstay.notification.api.NotificationSender;
import com.findstay.shared.event.BookingAccepted;
import com.findstay.shared.event.BookingCancelled;
import com.findstay.shared.event.BookingCheckedIn;
import com.findstay.shared.event.BookingCheckedOut;
import com.findstay.shared.event.BookingCompleted;
import com.findstay.shared.event.BookingConfirmed;
import com.findstay.shared.event.BookingDeclined;
import com.findstay.shared.event.BookingExpired;
import com.findstay.shared.event.BookingRequested;
import com.findstay.shared.event.EventMeta;
import com.findstay.shared.event.PaymentFailed;
import com.findstay.shared.event.PaymentSucceeded;
import com.findstay.shared.id.IdGenerator;
import com.findstay.shared.job.BackgroundJobs;
import com.findstay.testing.Req;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@Req("S2-13")
class Sprint2NotificationSubscriberTest {

    private static final UUID GUEST_ID = UUID.fromString("01934e60-0000-7000-8000-000000000010");
    private static final UUID OWNER_ID = UUID.fromString("01934e60-0000-7000-8000-000000000020");
    private static final UUID ADMIN_ID = UUID.fromString("01934e60-0000-7000-8000-000000000030");
    private static final UUID BOOKING_ID = UUID.fromString("01934e60-0000-7000-8000-000000000040");
    private static final UUID PROPERTY_ID = UUID.fromString("01934e60-0000-7000-8000-000000000050");
    private static final UUID PAYMENT_ID = UUID.fromString("01934e60-0000-7000-8000-000000000060");

    @Test
    void notifiesGuestAndOwnerOnAllFrozenSprint2EventsAndAlertsAdminsOnPaymentFailure() {
        NotificationSender sender = mock(NotificationSender.class);
        IdentityAdminApi adminApi = mock(IdentityAdminApi.class);
        when(adminApi.listActiveAdmins()).thenReturn(List.of(
                new AdminUserView(ADMIN_ID, "admin@findstay.gh", "Admin", null, "ADMIN", "ACTIVE", null, null, Instant.now())
        ));

        Sprint2NotificationSubscriber subscriber = new Sprint2NotificationSubscriber(sender, adminApi);
        EventMeta meta = new EventMeta(UUID.randomUUID(), Instant.parse("2026-12-20T00:00:00Z"));

        subscriber.onBookingRequested(new BookingRequested(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa",
                GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null,
                LocalDate.of(2026, 12, 24), LocalDate.of(2026, 12, 26), 50000L));
        subscriber.onBookingAccepted(new BookingAccepted(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null));
        subscriber.onBookingDeclined(new BookingDeclined(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null, "Dates unavailable"));
        subscriber.onBookingExpired(new BookingExpired(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null));
        subscriber.onBookingConfirmed(new BookingConfirmed(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null, 50000L));
        subscriber.onBookingCancelled(new BookingCancelled(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null, "GUEST", "Change of plans"));
        subscriber.onBookingCheckedIn(new BookingCheckedIn(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null));
        subscriber.onBookingCheckedOut(new BookingCheckedOut(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null));
        subscriber.onBookingCompleted(new BookingCompleted(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null));
        subscriber.onPaymentSucceeded(new PaymentSucceeded(
                meta, PAYMENT_ID, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null, 50000L, "PAYSTACK-123"));
        subscriber.onPaymentFailed(new PaymentFailed(
                meta, PAYMENT_ID, BOOKING_ID, PROPERTY_ID, "Takoradi Villa", GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null, 50000L, "Insufficient funds"));

        ArgumentCaptor<NotificationRequest> captor = ArgumentCaptor.forClass(NotificationRequest.class);
        verify(sender, times(23)).send(captor.capture());

        List<NotificationRequest> sent = captor.getAllValues();
        assertThat(sent).filteredOn(r -> GUEST_ID.equals(r.recipientId())).hasSize(11);
        assertThat(sent).filteredOn(r -> OWNER_ID.equals(r.recipientId())).hasSize(11);
        assertThat(sent).filteredOn(r -> ADMIN_ID.equals(r.recipientId()))
                .singleElement()
                .satisfies(r -> assertThat(r.eventType()).isEqualTo(Sprint2NotificationSubscriber.ADMIN_PAYMENT_FAILED));
    }

    @Test
    void alertsAdminsWhenOutboundNotificationDeliveryFails() {
        NotificationRepository notifications = mock(NotificationRepository.class);
        NotificationTemplateRepository templates = mock(NotificationTemplateRepository.class);
        NotificationPreferenceRepository preferences = mock(NotificationPreferenceRepository.class);
        NotificationDeliveryRepository deliveries = mock(NotificationDeliveryRepository.class);
        NotificationAdapters.EmailProviderAdapter emailAdapter = mock(NotificationAdapters.EmailProviderAdapter.class);
        NotificationAdapters.SmsProviderAdapter smsAdapter = mock(NotificationAdapters.SmsProviderAdapter.class);
        BackgroundJobs backgroundJobs = mock(BackgroundJobs.class);
        IdentityAdminApi adminApi = mock(IdentityAdminApi.class);
        IdGenerator ids = UUID::randomUUID;
        Clock clock = Clock.fixed(Instant.parse("2026-12-20T00:00:00Z"), ZoneOffset.UTC);

        when(templates.findByEventTypeAndChannelAndActiveTrue(anyString(), anyString())).thenReturn(Optional.empty());
        when(preferences.findByUserIdAndEventTypeAndChannel(any(), anyString(), anyString())).thenReturn(Optional.empty());
        when(emailAdapter.sendEmail(anyString(), anyString(), anyString()))
                .thenThrow(new IllegalStateException("SMTP timeout"));
        when(adminApi.listActiveAdmins()).thenReturn(List.of(
                new AdminUserView(ADMIN_ID, "admin@findstay.gh", "Admin", null, "ADMIN", "ACTIVE", null, null, Instant.now())
        ));

        NotificationService service = new NotificationService(
                notifications, templates, preferences, deliveries,
                emailAdapter, smsAdapter, backgroundJobs, ids, clock,
                false, false, adminApi);

        service.send(new NotificationRequest(
                GUEST_ID, "BOOKING_CONFIRMED", "Confirmed", "Your stay is confirmed",
                java.util.Map.of(), "g@test.gh", null));

        ArgumentCaptor<Notification> savedNotif = ArgumentCaptor.forClass(Notification.class);
        verify(notifications, times(2)).saveAndFlush(savedNotif.capture());

        List<Notification> saved = savedNotif.getAllValues();
        assertThat(saved).hasSize(2);
        assertThat(saved.get(0).getUserId()).isEqualTo(GUEST_ID);
        assertThat(saved.get(1).getUserId()).isEqualTo(ADMIN_ID);
        assertThat(saved.get(1).getEventType()).isEqualTo(NotificationService.ADMIN_NOTIFICATION_DELIVERY_FAILED);
    }

    @Test
    void resolvesMissingGuestAndOwnerEmailsFromIdentityAndSendsDirectEmailForInvites() {
        NotificationSender sender = mock(NotificationSender.class);
        IdentityAdminApi adminApi = mock(IdentityAdminApi.class);
        when(adminApi.findEmailByUserId(GUEST_ID)).thenReturn(Optional.of("guest-fallback@test.gh"));
        when(adminApi.findEmailByUserId(OWNER_ID)).thenReturn(Optional.of("owner-fallback@test.gh"));

        Sprint2NotificationSubscriber subscriber = new Sprint2NotificationSubscriber(sender, adminApi);
        EventMeta meta = new EventMeta(UUID.randomUUID(), Instant.parse("2026-12-20T00:00:00Z"));
        subscriber.onBookingConfirmed(new BookingConfirmed(
                meta, BOOKING_ID, PROPERTY_ID, "Takoradi Villa",
                GUEST_ID, OWNER_ID, null, null, null, null, 50000L));

        ArgumentCaptor<NotificationRequest> captor = ArgumentCaptor.forClass(NotificationRequest.class);
        verify(sender, times(2)).send(captor.capture());
        assertThat(captor.getAllValues())
                .extracting(NotificationRequest::recipientEmail)
                .containsExactlyInAnyOrder("guest-fallback@test.gh", "owner-fallback@test.gh");
    }

    @Test
    void sendDirectEmailRendersTemplateAndCallsEmailAdapter() {
        NotificationRepository notifications = mock(NotificationRepository.class);
        NotificationTemplateRepository templates = mock(NotificationTemplateRepository.class);
        NotificationPreferenceRepository preferences = mock(NotificationPreferenceRepository.class);
        NotificationDeliveryRepository deliveries = mock(NotificationDeliveryRepository.class);
        NotificationAdapters.EmailProviderAdapter emailAdapter = mock(NotificationAdapters.EmailProviderAdapter.class);
        NotificationAdapters.SmsProviderAdapter smsAdapter = mock(NotificationAdapters.SmsProviderAdapter.class);
        BackgroundJobs backgroundJobs = mock(BackgroundJobs.class);
        IdGenerator ids = UUID::randomUUID;
        Clock clock = Clock.fixed(Instant.parse("2026-12-20T00:00:00Z"), ZoneOffset.UTC);

        when(templates.findByEventTypeAndChannelAndActiveTrue("ORG_STAFF_INVITED", "EMAIL"))
                .thenReturn(Optional.empty());
        when(emailAdapter.providerName()).thenReturn("resend");
        when(emailAdapter.sendEmail(anyString(), anyString(), anyString())).thenReturn("re_msg_123");

        NotificationService service = new NotificationService(
                notifications, templates, preferences, deliveries,
                emailAdapter, smsAdapter, backgroundJobs, ids, clock,
                false, false, null);

        service.sendDirectEmail(
                "ORG_STAFF_INVITED",
                "staff@test.gh",
                java.util.Map.of("companyName", "Daring Stays", "invitationLink", "https://findstay-web.obboyebossman.workers.dev/owner/invitations/tok"),
                "You are invited to join Daring Stays",
                "Accept at https://findstay-web.obboyebossman.workers.dev/owner/invitations/tok");

        verify(emailAdapter).sendEmail(
                "staff@test.gh",
                "You are invited to join Daring Stays",
                "Accept at https://findstay-web.obboyebossman.workers.dev/owner/invitations/tok");
    }
}
