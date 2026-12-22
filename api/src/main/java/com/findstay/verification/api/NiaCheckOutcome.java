package com.findstay.verification.api;

/**
 * Outcome of an automated National Identification Authority (NIA) Ghana Card check.
 *
 * <p>Automated checks supplement — and never bypass — manual admin review when disabled,
 * unreachable, or inconclusive.
 */
public enum NiaCheckOutcome {
    VERIFIED,
    MISMATCH,
    INCONCLUSIVE,
    PROVIDER_DISABLED,
    PROVIDER_UNAVAILABLE
}
