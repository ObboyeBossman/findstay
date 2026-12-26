package com.findstay.payout.internal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.findstay.notification.api.NotificationSender;
import com.findstay.organization.api.OrganizationAccessApi;
import com.findstay.payment.api.PaymentQueryApi;
import com.findstay.payment.api.SettledBookingPayment;
import com.findstay.shared.event.BookingCompleted;
import com.findstay.shared.event.EventMeta;
import com.findstay.shared.id.IdGenerator;
import com.findstay.shared.job.BackgroundJobs;
import com.findstay.shared.security.OrgMembership;
import com.findstay.shared.security.OrgRole;
import com.findstay.testing.Req;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@Req("S3-02")
class PayoutServiceTest {

    private static final UUID BOOKING_ID = UUID.fromString("01934e60-0000-7000-8000-000000000101");
    private static final UUID ORG_ID = UUID.fromString("01934e60-0000-7000-8000-000000000102");
    private static final UUID PROPERTY_ID = UUID.fromString("01934e60-0000-7000-8000-000000000103");
    private static final UUID OWNER_ID = UUID.fromString("01934e60-0000-7000-8000-000000000104");
    private static final UUID GUEST_ID = UUID.fromString("01934e60-0000-7000-8000-000000000105");
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-12-20T00:00:00Z"), ZoneOffset.UTC);

    @Test
    void schedulesPayoutOnlyOnceForCompletedStay() {
        PayoutRepository payouts = mock(PayoutRepository.class);
        PaystackTransferEventRepository events = mock(PaystackTransferEventRepository.class);
        PaystackTransferGateway gateway = mock(PaystackTransferGateway.class);
        OrganizationAccessApi orgApi = mock(OrganizationAccessApi.class);
        PaymentQueryApi paymentQueryApi = mock(PaymentQueryApi.class);
        NotificationSender notifier = mock(NotificationSender.class);
        BackgroundJobs jobs = mock(BackgroundJobs.class);
        IdGenerator ids = UUID::randomUUID;

        when(orgApi.findMembershipsByUserId(OWNER_ID)).thenReturn(List.of(
                new OrgMembership(ORG_ID, "FindStay Host", OrgRole.OWNER, true, Set.of(PROPERTY_ID))));
        when(paymentQueryApi.findPaidBookingSettlement(BOOKING_ID)).thenReturn(Optional.of(
                new SettledBookingPayment(UUID.randomUUID(), BOOKING_ID, ORG_ID, PROPERTY_ID,
                        100_000L, 10_000L, 0L, 90_000L, 90_000L, "GHS")));
        when(payouts.findByBookingId(BOOKING_ID)).thenReturn(Optional.empty());
        when(payouts.saveAndFlush(any(Payout.class))).thenAnswer(inv -> inv.getArgument(0));

        PayoutService service = new PayoutService(
                payouts, events, gateway, orgApi, paymentQueryApi, notifier, jobs,
                new ObjectMapper(), ids, FIXED_CLOCK, "", false);

        service.onBookingCompleted(new BookingCompleted(
                new EventMeta(UUID.randomUUID(), Instant.now()),
                BOOKING_ID, PROPERTY_ID, "Beachfront Suite",
                GUEST_ID, OWNER_ID, "g@test.gh", null, "o@test.gh", null));

        verify(payouts, times(1)).saveAndFlush(any(Payout.class));
    }

    @Test
    void retriesFailedTransferSafelyWithBackoff() {
        PayoutRepository payouts = mock(PayoutRepository.class);
        PaystackTransferEventRepository events = mock(PaystackTransferEventRepository.class);
        PaystackTransferGateway gateway = mock(PaystackTransferGateway.class);
        OrganizationAccessApi orgApi = mock(OrganizationAccessApi.class);
        PaymentQueryApi paymentQueryApi = mock(PaymentQueryApi.class);
        NotificationSender notifier = mock(NotificationSender.class);
        BackgroundJobs jobs = mock(BackgroundJobs.class);

        Payout scheduled = new Payout(
                UUID.randomUUID(), BOOKING_ID, ORG_ID, PROPERTY_ID, "Beachfront Suite",
                OWNER_ID, 100_000L, 10_000L, "RCP_123", FIXED_CLOCK.instant(), FIXED_CLOCK.instant());

        when(payouts.findByStatusAndScheduledForLessThanEqualOrderByScheduledForAsc(anyString(), any()))
                .thenReturn(List.of(scheduled));
        when(payouts.findByStatusAndAttemptsLessThanAndNextRetryAtLessThanEqualOrderByNextRetryAtAsc(
                anyString(), any(Integer.class), any()))
                .thenReturn(List.of());
        when(gateway.initiateTransfer(anyLong(), anyString(), anyString(), anyString()))
                .thenThrow(new IllegalStateException("Paystack timeout"));

        PayoutService service = new PayoutService(
                payouts, events, gateway, orgApi, paymentQueryApi, notifier, jobs,
                new ObjectMapper(), UUID::randomUUID, FIXED_CLOCK, "", false);

        int count = service.processDuePayouts();
        assertThat(count).isEqualTo(1);
        assertThat(scheduled.getStatus()).isEqualTo(Payout.STATUS_FAILED);
        assertThat(scheduled.getAttempts()).isEqualTo(1);
        assertThat(scheduled.getNextRetryAt()).isAfter(FIXED_CLOCK.instant());
    }

    @Test
    void processesPaystackTransferWebhookOnceAndIgnoresDuplicates() {
        PayoutRepository payouts = mock(PayoutRepository.class);
        PaystackTransferEventRepository events = mock(PaystackTransferEventRepository.class);
        PaystackTransferGateway gateway = mock(PaystackTransferGateway.class);
        OrganizationAccessApi orgApi = mock(OrganizationAccessApi.class);
        PaymentQueryApi paymentQueryApi = mock(PaymentQueryApi.class);
        NotificationSender notifier = mock(NotificationSender.class);
        BackgroundJobs jobs = mock(BackgroundJobs.class);

        Payout processing = new Payout(
                UUID.randomUUID(), BOOKING_ID, ORG_ID, PROPERTY_ID, "Beachfront Suite",
                OWNER_ID, 100_000L, 10_000L, "RCP_123", FIXED_CLOCK.instant(), FIXED_CLOCK.instant());
        processing.markProcessing("FS-PAYOUT-1", "TRF_1", FIXED_CLOCK.instant());

        when(events.existsByEventKey("transfer.success:FS-PAYOUT-1"))
                .thenReturn(false)
                .thenReturn(true);
        when(payouts.findByTransferReference("FS-PAYOUT-1")).thenReturn(Optional.of(processing));

        PayoutService service = new PayoutService(
                payouts, events, gateway, orgApi, paymentQueryApi, notifier, jobs,
                new ObjectMapper(), UUID::randomUUID, FIXED_CLOCK, "", false);

        String webhookBody = """
                {"event":"transfer.success","data":{"reference":"FS-PAYOUT-1","transfer_code":"TRF_1"}}
                """;

        assertThat(service.handlePaystackTransferWebhook(webhookBody, null)).isTrue();
        assertThat(processing.getStatus()).isEqualTo(Payout.STATUS_PAID);
        assertThat(processing.getSettledAt()).isEqualTo(FIXED_CLOCK.instant());
        verify(paymentQueryApi, times(1)).recordEscrowRelease(BOOKING_ID, 90_000L, "FS-PAYOUT-1");

        // Duplicate delivery must be ignored
        assertThat(service.handlePaystackTransferWebhook(webhookBody, null)).isFalse();
        verify(notifier, times(1)).send(any());
        verify(payouts, times(1)).saveAndFlush(processing);
        verify(events, times(1)).saveAndFlush(any(PaystackTransferEvent.class));
        verify(gateway, never()).initiateTransfer(anyLong(), anyString(), anyString(), anyString());
    }
}
