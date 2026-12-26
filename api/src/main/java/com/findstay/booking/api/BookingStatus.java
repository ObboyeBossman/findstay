package com.findstay.booking.api;

/**
 * Frozen Sprint 2 booking lifecycle statuses ({@code S2-07}, {@code docs/scrum/sprint-02/sprint-02.md} §7.5).
 */
public enum BookingStatus {
    PENDING,
    AWAITING_PAYMENT,
    CONFIRMED,
    CHECKED_IN,
    CHECKED_OUT,
    COMPLETED,
    DECLINED,
    CANCELLED,
    EXPIRED
}
