package com.findstay.payment.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

interface LedgerEntryRepository extends JpaRepository<LedgerEntry, UUID> {

    List<LedgerEntry> findByChargeIdOrderByCreatedAtAsc(UUID chargeId);

    boolean existsByReferenceAndEntryType(String reference, String entryType);
}
