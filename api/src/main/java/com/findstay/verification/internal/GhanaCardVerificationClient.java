package com.findstay.verification.internal;

import com.findstay.verification.api.NiaCheckOutcome;

/**
 * Provider-agnostic port for verifying an owner's Ghana Card PIN against the National
 * Identification Authority (NIA) registry.
 *
 * <p>Implementations must never log raw Ghana Card numbers, API keys, or unmasked
 * third-party payloads (NFR-28, Ghana Data Protection Act 843).
 */
interface GhanaCardVerificationClient {

    /**
     * Verifies a normalised Ghana Card PIN ({@code GHA-XXXXXXXXX-X}) and optionally cross-checks
     * the NIA-registered name against {@code expectedFullName} in memory.
     *
     * @param normalizedGhanaCardNumber validated, uppercase Ghana Card number
     * @param expectedFullName          account holder's profile name to match in memory (nullable)
     * @return safe verification result without raw PII or secret values
     */
    GhanaCardVerificationResult verify(String normalizedGhanaCardNumber, String expectedFullName);

    default GhanaCardVerificationResult verify(String normalizedGhanaCardNumber) {
        return verify(normalizedGhanaCardNumber, null);
    }

    record GhanaCardVerificationResult(
            NiaCheckOutcome outcome,
            String provider,
            String referenceId,
            String summary
    ) {
        @Override
        public String toString() {
            return "GhanaCardVerificationResult[outcome=" + outcome
                    + ", provider=" + provider
                    + ", referenceId=" + referenceId + "]";
        }
    }
}
