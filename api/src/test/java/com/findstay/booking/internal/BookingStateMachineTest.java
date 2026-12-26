package com.findstay.booking.internal;

import com.findstay.booking.api.BookingStatus;
import com.findstay.shared.error.AppException;
import com.findstay.testing.Req;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Req("FR-44")
class BookingStateMachineTest {

    @Test
    void permitsExpectedSprint2LifecycleTransitions() {
        assertThat(BookingStateMachine.canTransition(BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.PENDING, BookingStatus.DECLINED)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.PENDING, BookingStatus.CANCELLED)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.PENDING, BookingStatus.EXPIRED)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.AWAITING_PAYMENT, BookingStatus.CONFIRMED)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.AWAITING_PAYMENT, BookingStatus.CANCELLED)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.AWAITING_PAYMENT, BookingStatus.EXPIRED)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.CONFIRMED, BookingStatus.CANCELLED)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.CHECKED_IN, BookingStatus.CHECKED_OUT)).isTrue();
        assertThat(BookingStateMachine.canTransition(BookingStatus.CHECKED_OUT, BookingStatus.COMPLETED)).isTrue();
    }

    @Test
    void rejectsIllegalAndTerminalTransitions() {
        assertThatThrownBy(() -> BookingStateMachine.requireTransition(BookingStatus.PENDING, BookingStatus.CONFIRMED))
                .isInstanceOf(AppException.class);
        assertThatThrownBy(() -> BookingStateMachine.requireTransition(BookingStatus.DECLINED, BookingStatus.CONFIRMED))
                .isInstanceOf(AppException.class);
        assertThatThrownBy(() -> BookingStateMachine.requireTransition(BookingStatus.EXPIRED, BookingStatus.AWAITING_PAYMENT))
                .isInstanceOf(AppException.class);
        assertThatThrownBy(() -> BookingStateMachine.requireTransition(BookingStatus.CANCELLED, BookingStatus.PENDING))
                .isInstanceOf(AppException.class);
        assertThatThrownBy(() -> BookingStateMachine.requireTransition(BookingStatus.COMPLETED, BookingStatus.CANCELLED))
                .isInstanceOf(AppException.class);
    }
}
