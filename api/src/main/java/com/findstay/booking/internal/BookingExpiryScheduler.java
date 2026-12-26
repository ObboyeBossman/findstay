package com.findstay.booking.internal;

import com.findstay.shared.job.BackgroundJobs;
import jakarta.annotation.PostConstruct;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Periodically expires overdue {@code AWAITING_PAYMENT} bookings and releases their holds
 * ({@code S2-07}, {@code P-10}). Runs once immediately on startup to catch up after any downtime.
 */
@Component
@ConditionalOnProperty(
        name = "findstay.booking.expiry-scheduler-enabled",
        havingValue = "true",
        matchIfMissing = true
)
class BookingExpiryScheduler {

    private final BookingService bookingService;
    private final BackgroundJobs backgroundJobs;

    BookingExpiryScheduler(BookingService bookingService, BackgroundJobs backgroundJobs) {
        this.bookingService = bookingService;
        this.backgroundJobs = backgroundJobs;
    }

    @PostConstruct
    void start() {
        backgroundJobs.runOnce("booking-expiry-catchup", bookingService::expireOverdueHolds);
        backgroundJobs.runEvery("booking-expiry-sweep", Duration.ofMinutes(1), bookingService::expireOverdueHolds);
    }
}
