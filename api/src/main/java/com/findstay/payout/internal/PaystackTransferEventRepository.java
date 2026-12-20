package com.findstay.payout.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

interface PaystackTransferEventRepository extends JpaRepository<PaystackTransferEvent, UUID> {

    boolean existsByEventKey(String eventKey);
}
