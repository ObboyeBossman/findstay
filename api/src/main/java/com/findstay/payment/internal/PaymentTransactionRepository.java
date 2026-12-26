package com.findstay.payment.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, UUID> {

    Optional<PaymentTransaction> findByProviderReference(String providerReference);

    List<PaymentTransaction> findByChargeIdOrderByCreatedAtDesc(UUID chargeId);
}
