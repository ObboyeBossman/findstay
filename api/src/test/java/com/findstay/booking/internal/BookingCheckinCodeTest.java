package com.findstay.booking.internal;

import com.findstay.audit.api.AuditRecorder;
import com.findstay.availability.api.AvailabilityGate;
import com.findstay.booking.api.BookingStatus;
import com.findstay.booking.internal.BookingDtos.BookingResponse;
import com.findstay.booking.internal.BookingDtos.CheckinCodeResponse;
import com.findstay.listing.api.CatalogQuery;
import com.findstay.organization.api.OrganizationAccessApi;
import com.findstay.organization.api.OrganizationSummary;
import com.findstay.shared.error.AppException;
import com.findstay.shared.event.BookingCheckedIn;
import com.findstay.shared.event.EventMeta;
import com.findstay.shared.event.DomainEventPublisher;
import com.findstay.shared.id.IdGenerator;
import com.findstay.shared.security.OrgMembership;
import com.findstay.shared.security.OrgRole;
import com.findstay.shared.security.OrgScope;
import com.findstay.shared.time.GhanaTime;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BookingCheckinCodeTest {

    @Mock
    private BookingRepository bookingRepository;
    @Mock
    private BookingStatusHistoryRepository historyRepository;
    @Mock
    private CatalogQuery catalogQuery;
    @Mock
    private AvailabilityGate availabilityGate;
    @Mock
    private OrganizationAccessApi organizationAccessApi;
    @Mock
    private AuditRecorder auditRecorder;
    @Mock
    private DomainEventPublisher events;
    @Mock
    private OrgScope orgScope;
    @Mock
    private IdGenerator idGenerator;

    private Instant now;
    private BookingService bookingService;
    private UUID orgId;
    private UUID propertyId;
    private UUID ownerId;
    private UUID guestId;
    private UUID bookingId;

    @BeforeEach
    void setUp() {
        now = Instant.parse("2026-12-29T12:00:00Z");
        Clock fixedClock = Clock.fixed(now, ZoneOffset.UTC);
        bookingService = new BookingService(
                bookingRepository,
                historyRepository,
                catalogQuery,
                availabilityGate,
                organizationAccessApi,
                auditRecorder,
                events,
                orgScope,
                idGenerator,
                fixedClock,
                30,
                false
        );

        orgId = UUID.randomUUID();
        propertyId = UUID.randomUUID();
        ownerId = UUID.randomUUID();
        guestId = UUID.randomUUID();
        bookingId = UUID.randomUUID();

        lenient().when(orgScope.requirePropertyAccess(ownerId, orgId, propertyId, "Booking"))
                .thenReturn(new OrgMembership(orgId, "Test Org", OrgRole.OWNER, true, Set.of(propertyId)));
        lenient().when(bookingRepository.saveAndFlush(any(Booking.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        lenient().when(historyRepository.findByBookingIdOrderByCreatedAtAsc(bookingId))
                .thenReturn(List.of());
        lenient().when(events.newMeta()).thenReturn(new EventMeta(UUID.randomUUID(), now));
        lenient().when(organizationAccessApi.findOrganizationById(orgId))
                .thenReturn(Optional.of(new OrganizationSummary(
                        orgId, "Test Org", "Test Org", "APPROVED", "owner@test.gh", "+233200000000", now)));
    }

    private Booking confirmedBooking(LocalDate checkInDate) {
        Booking b = new Booking(
                bookingId,
                orgId,
                propertyId,
                "Test Stay",
                "Accra",
                UUID.randomUUID(),
                "Room 1",
                guestId,
                "guest@test.gh",
                null,
                ownerId,
                checkInDate,
                checkInDate.plusDays(2),
                2,
                1,
                50000L,
                100000L,
                0L,
                100000L,
                "GHS",
                null,
                now.minus(1, ChronoUnit.HOURS)
        );
        b.transitionToConfirmed(now.minus(30, ChronoUnit.MINUTES));
        return b;
    }

    @Test
    void rejectsCodeGenerationBeforeCheckInDate() {
        Booking booking = confirmedBooking(GhanaTime.dateOf(now).plusDays(1));
        when(bookingRepository.findByIdForUpdate(bookingId)).thenReturn(Optional.of(booking));

        assertThatThrownBy(() -> bookingService.generateCheckinCode(ownerId, bookingId))
                .isInstanceOf(AppException.class)
                .hasMessageContaining("on or after the booking check-in date");
    }

    @Test
    void locksAfterFiveWrongAttemptsAndUnlocksWhenOwnerGeneratesNewCode() {
        Booking booking = confirmedBooking(GhanaTime.dateOf(now));
        when(bookingRepository.findByIdForUpdate(bookingId)).thenReturn(Optional.of(booking));

        CheckinCodeResponse first = bookingService.generateCheckinCode(ownerId, bookingId);
        assertThat(first.code()).matches("\\d{6}");
        assertThat(first.expiresAt()).isEqualTo(now.plus(15, ChronoUnit.MINUTES));

        String wrong = first.code().equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 4; i++) {
            assertThatThrownBy(() -> bookingService.checkInWithCode(guestId, bookingId, wrong))
                    .isInstanceOf(AppException.class)
                    .hasMessageContaining("Incorrect check-in code");
        }

        // 5th wrong attempt locks the code
        assertThatThrownBy(() -> bookingService.checkInWithCode(guestId, bookingId, wrong))
                .isInstanceOf(AppException.class)
                .hasMessageContaining("locked");
        assertThat(booking.isCheckinCodeLocked()).isTrue();

        // Even the valid first code is rejected while locked
        assertThatThrownBy(() -> bookingService.checkInWithCode(guestId, bookingId, first.code()))
                .isInstanceOf(AppException.class)
                .hasMessageContaining("locked");

        // Owner generates a new code -> resets lock and cancels old code
        CheckinCodeResponse second = bookingService.generateCheckinCode(ownerId, bookingId);
        assertThat(second.code()).matches("\\d{6}");
        assertThat(booking.isCheckinCodeLocked()).isFalse();

        BookingResponse checkedIn = bookingService.checkInWithCode(guestId, bookingId, second.code());
        assertThat(checkedIn.status()).isEqualTo(BookingStatus.CHECKED_IN.name());

        ArgumentCaptor<BookingCheckedIn> eventCaptor = ArgumentCaptor.forClass(BookingCheckedIn.class);
        verify(events).publish(eventCaptor.capture());
        assertThat(eventCaptor.getValue().bookingId()).isEqualTo(bookingId);

        // Single-use: cannot check in again
        assertThatThrownBy(() -> bookingService.checkInWithCode(guestId, bookingId, second.code()))
                .isInstanceOf(AppException.class);
    }

    @Test
    void rejectsExpiredCode() {
        Booking booking = confirmedBooking(GhanaTime.dateOf(now));
        when(bookingRepository.findByIdForUpdate(bookingId)).thenReturn(Optional.of(booking));

        CheckinCodeResponse issued = bookingService.generateCheckinCode(ownerId, bookingId);
        // Force expiry in the past
        booking.issueCheckinCode(booking.getCheckinCodeHash(), now.minusSeconds(1), now);

        assertThatThrownBy(() -> bookingService.checkInWithCode(guestId, bookingId, issued.code()))
                .isInstanceOf(AppException.class)
                .hasMessageContaining("expired");
    }
}
