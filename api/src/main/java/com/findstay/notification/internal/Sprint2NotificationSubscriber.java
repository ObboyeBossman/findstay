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
import com.findstay.shared.event.PaymentFailed;
import com.findstay.shared.event.PaymentSucceeded;
import com.findstay.shared.money.Money;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Subscribes to the frozen Sprint 2 booking and payment domain events ({@code S2-13})
 * and dispatches alerts to guests, property owners, and (on payment failures) admins.
 */
@Component
class Sprint2NotificationSubscriber {

    static final String ADMIN_PAYMENT_FAILED = "ADMIN_PAYMENT_FAILED";

    private final NotificationSender sender;
    private final IdentityAdminApi identityAdminApi;

    Sprint2NotificationSubscriber(NotificationSender sender, IdentityAdminApi identityAdminApi) {
        this.sender = sender;
        this.identityAdminApi = identityAdminApi;
    }

    @EventListener
    @Transactional
    public void onBookingRequested(BookingRequested event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        vars.put("checkInDate", String.valueOf(event.checkInDate()));
        vars.put("checkOutDate", String.valueOf(event.checkOutDate()));
        vars.put("amountGhs", Money.ofPesewas(event.totalPesewas()).display());

        notifyBoth(
                "BOOKING_REQUESTED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Booking request sent",
                "Your booking request for " + event.propertyName() + " has been sent.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "New booking request",
                "You received a new booking request for " + event.propertyName() + ".",
                vars);
    }

    @EventListener
    @Transactional
    public void onBookingAccepted(BookingAccepted event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        notifyBoth(
                "BOOKING_ACCEPTED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Booking request accepted",
                "Your booking request for " + event.propertyName() + " was accepted. Complete payment to confirm.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Booking request accepted",
                "You accepted a booking request for " + event.propertyName() + ".",
                vars);
    }

    @EventListener
    @Transactional
    public void onBookingDeclined(BookingDeclined event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        vars.put("reason", event.reason() == null ? "" : event.reason());
        notifyBoth(
                "BOOKING_DECLINED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Booking request declined",
                "Your booking request for " + event.propertyName() + " was declined.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Booking request declined",
                "You declined a booking request for " + event.propertyName() + ".",
                vars);
    }

    @EventListener
    @Transactional
    public void onBookingExpired(BookingExpired event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        notifyBoth(
                "BOOKING_EXPIRED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Booking request expired",
                "Your pending booking for " + event.propertyName() + " has expired.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Booking request expired",
                "A pending booking for " + event.propertyName() + " has expired.",
                vars);
    }

    @EventListener
    @Transactional
    public void onBookingConfirmed(BookingConfirmed event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        vars.put("amountGhs", Money.ofPesewas(event.totalPesewas()).display());
        notifyBoth(
                "BOOKING_CONFIRMED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Booking confirmed",
                "Your booking at " + event.propertyName() + " is confirmed.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Booking confirmed",
                "A booking at " + event.propertyName() + " is now confirmed.",
                vars);
    }

    @EventListener
    @Transactional
    public void onBookingCancelled(BookingCancelled event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        vars.put("cancelledByRole", event.cancelledByRole() == null ? "" : event.cancelledByRole());
        vars.put("reason", event.reason() == null ? "" : event.reason());
        notifyBoth(
                "BOOKING_CANCELLED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Booking cancelled",
                "Your booking at " + event.propertyName() + " was cancelled.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Booking cancelled",
                "A booking at " + event.propertyName() + " was cancelled.",
                vars);
    }

    @EventListener
    @Transactional
    public void onBookingCheckedIn(BookingCheckedIn event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        notifyBoth(
                "BOOKING_CHECKED_IN",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Checked in",
                "Welcome! Your check-in at " + event.propertyName() + " is recorded.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Guest checked in",
                "Guest check-in recorded for " + event.propertyName() + ".",
                vars);
    }

    @EventListener
    @Transactional
    public void onBookingCheckedOut(BookingCheckedOut event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        notifyBoth(
                "BOOKING_CHECKED_OUT",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Checked out",
                "Your check-out from " + event.propertyName() + " is recorded.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Guest checked out",
                "Guest check-out recorded for " + event.propertyName() + ".",
                vars);
    }

    @EventListener
    @Transactional
    public void onBookingCompleted(BookingCompleted event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        notifyBoth(
                "BOOKING_COMPLETED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Stay completed",
                "Thank you for staying at " + event.propertyName() + "!",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Booking completed",
                "Booking at " + event.propertyName() + " is marked completed.",
                vars);
    }

    @EventListener
    @Transactional
    public void onPaymentSucceeded(PaymentSucceeded event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        vars.put("paymentId", event.paymentId().toString());
        vars.put("amountGhs", Money.ofPesewas(event.amountPesewas()).display());
        vars.put("providerReference", event.providerReference() == null ? "" : event.providerReference());
        notifyBoth(
                "PAYMENT_SUCCEEDED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Payment received",
                "Payment of " + vars.get("amountGhs") + " succeeded for " + event.propertyName() + ".",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Guest payment received",
                "Payment of " + vars.get("amountGhs") + " succeeded for " + event.propertyName() + ".",
                vars);
    }

    @EventListener
    @Transactional
    public void onPaymentFailed(PaymentFailed event) {
        Map<String, Object> vars = baseVars(event.bookingId(), event.propertyId(), event.propertyName());
        vars.put("paymentId", event.paymentId().toString());
        vars.put("amountGhs", Money.ofPesewas(event.amountPesewas()).display());
        vars.put("failureReason", event.failureReason() == null ? "Unknown error" : event.failureReason());

        notifyBoth(
                "PAYMENT_FAILED",
                event.guestUserId(), event.guestEmail(), event.guestPhone(),
                "Payment failed",
                "Your payment of " + vars.get("amountGhs") + " for " + event.propertyName() + " failed.",
                event.ownerUserId(), event.ownerEmail(), event.ownerPhone(),
                "Guest payment failed",
                "A payment of " + vars.get("amountGhs") + " for " + event.propertyName() + " failed.",
                vars);

        notifyAdmins(
                ADMIN_PAYMENT_FAILED,
                "Payment failed for " + event.propertyName(),
                "Payment " + event.paymentId() + " (" + vars.get("amountGhs") + ") failed: " + vars.get("failureReason"),
                vars);
    }

    private void notifyBoth(
            String eventType,
            UUID guestUserId, String guestEmail, String guestPhone,
            String guestTitle, String guestBody,
            UUID ownerUserId, String ownerEmail, String ownerPhone,
            String ownerTitle, String ownerBody,
            Map<String, Object> vars) {
        String resolvedGuestEmail = resolveEmail(guestEmail, guestUserId);
        String resolvedOwnerEmail = resolveEmail(ownerEmail, ownerUserId);

        if (guestUserId != null) {
            sender.send(new NotificationRequest(
                    guestUserId, eventType, guestTitle, guestBody, vars, resolvedGuestEmail, guestPhone));
        } else if (resolvedGuestEmail != null) {
            sender.sendDirectEmail(eventType, resolvedGuestEmail, vars, guestTitle, guestBody);
        }

        if (ownerUserId != null && !ownerUserId.equals(guestUserId)) {
            sender.send(new NotificationRequest(
                    ownerUserId, eventType, ownerTitle, ownerBody, vars, resolvedOwnerEmail, ownerPhone));
        } else if (ownerUserId == null && resolvedOwnerEmail != null
                && !resolvedOwnerEmail.equalsIgnoreCase(resolvedGuestEmail)) {
            sender.sendDirectEmail(eventType, resolvedOwnerEmail, vars, ownerTitle, ownerBody);
        }
    }

    private String resolveEmail(String providedEmail, UUID userId) {
        if (providedEmail != null && !providedEmail.isBlank()) {
            return providedEmail.trim();
        }
        if (userId != null && identityAdminApi != null) {
            return identityAdminApi.findEmailByUserId(userId).orElse(null);
        }
        return null;
    }

    private void notifyAdmins(
            String eventType,
            String title,
            String body,
            Map<String, Object> vars) {
        if (identityAdminApi == null) {
            return;
        }
        List<AdminUserView> admins = identityAdminApi.listActiveAdmins();
        for (AdminUserView admin : admins) {
            sender.send(new NotificationRequest(
                    admin.id(), eventType, title, body, vars, admin.email(), admin.phone()));
        }
    }

    private static Map<String, Object> baseVars(UUID bookingId, UUID propertyId, String propertyName) {
        Map<String, Object> vars = new LinkedHashMap<>();
        if (bookingId != null) vars.put("bookingId", bookingId.toString());
        if (propertyId != null) vars.put("propertyId", propertyId.toString());
        vars.put("propertyName", propertyName == null ? "your stay" : propertyName);
        return vars;
    }
}
