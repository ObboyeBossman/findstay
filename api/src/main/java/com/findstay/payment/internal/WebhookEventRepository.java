package com.findstay.payment.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

interface WebhookEventRepository extends JpaRepository<WebhookEvent, UUID> {

    boolean existsByProviderAndProviderEventId(String provider, String providerEventId);
}
