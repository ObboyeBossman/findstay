package com.findstay.verification.internal;

/**
 * Provider-agnostic check that uploaded images are a Ghana Card carrying the entered PIN.
 * Implementations never log or keep images, card numbers, names or provider payloads (NFR-28).
 */
interface GhanaCardDocumentChecker {

    enum Verdict {
        MATCHED, NAME_MISMATCH, INCONCLUSIVE, DISABLED, UNAVAILABLE,
        /** Rejected: the upload is clearly something else. */
        NOT_GHANA_CARD,
        /** Rejected: the PIN read from the card differs from the entered one. */
        PIN_MISMATCH
    }

    Verdict check(byte[] front, byte[] back, String normalizedPin, String expectedFullName);

    String providerName();

    /** Used when no document-verification provider is configured. */
    final class Disabled implements GhanaCardDocumentChecker {
        @Override
        public Verdict check(byte[] front, byte[] back, String normalizedPin, String expectedFullName) {
            return Verdict.DISABLED;
        }

        @Override
        public String providerName() {
            return "noop";
        }
    }
}
