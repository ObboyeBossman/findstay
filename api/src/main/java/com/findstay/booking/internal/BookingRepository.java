package com.findstay.booking.internal;

import com.findstay.booking.api.BookingStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface BookingRepository extends JpaRepository<Booking, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Booking b WHERE b.id = :id")
    Optional<Booking> findByIdForUpdate(@Param("id") UUID id);

    List<Booking> findByGuestUserIdOrderByCreatedAtDesc(UUID guestUserId);

    List<Booking> findByOrganizationIdOrderByCreatedAtDesc(UUID organizationId);

    List<Booking> findByOrganizationIdAndPropertyIdInOrderByCreatedAtDesc(
            UUID organizationId,
            Collection<UUID> propertyIds
    );

    @Query("""
            SELECT b FROM Booking b
            WHERE b.unitId = :unitId
              AND b.status = :status
              AND b.id <> :excludeId
              AND b.checkInDate < :checkOutDate
              AND b.checkOutDate > :checkInDate
            """)
    List<Booking> findOverlappingByStatus(
            @Param("unitId") UUID unitId,
            @Param("status") BookingStatus status,
            @Param("excludeId") UUID excludeId,
            @Param("checkInDate") LocalDate checkInDate,
            @Param("checkOutDate") LocalDate checkOutDate
    );

    @Query("""
            SELECT b FROM Booking b
            WHERE b.status = com.findstay.booking.api.BookingStatus.AWAITING_PAYMENT
              AND b.paymentExpiresAt IS NOT NULL
              AND b.paymentExpiresAt <= :now
            ORDER BY b.paymentExpiresAt ASC
            """)
    List<Booking> findExpiredAwaitingPayment(@Param("now") Instant now);
}
