package com.findstay.verification.api;

/**
 * Result of checking the uploaded Ghana Card images, as shown to reviewers. Clearly invalid uploads
 * are rejected at submission and never stored; everything here still goes to manual admin review.
 */
public enum DocumentCheckOutcome {
    /** A Ghana Card was recognised and its PIN equals the entered number. */
    MATCHED,
    /** The PIN matches, but the name on the card differs from the account holder's name. */
    NAME_MISMATCH,
    INCONCLUSIVE,
    PROVIDER_DISABLED,
    PROVIDER_UNAVAILABLE
}
