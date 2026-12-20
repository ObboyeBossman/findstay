package com.findstay.payout.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface PayoutRepository extends JpaRepository<Payout, UUID> {

    Optional<Payout> findByBookingId(UUID bookingId);

    Optional<Payout> findByTransferReference(String transferReference);

    Optional<Payout> findByPaystackTransferCode(String paystackTransferCode);

    List<Payout> findByOrganizationIdOrderByCreatedAtDesc(UUID organizationId);

    List<Payout> findByStatusAndScheduledForLessThanEqualOrderByScheduledForAsc(String status, Instant cutoff);

    List<Payout> findByStatusAndAttemptsLessThanAndNextRetryAtLessThanEqualOrderByNextRetryAtAsc(
            String status, int maxAttempts, Instant cutoff);
}
