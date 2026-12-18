package tech.devdaj.ledger.capture

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PasscodeFilterTest {
  @Test
  fun detectsCommonPasscodeNotifications() {
    assertTrue(PasscodeFilter.isPasscode("Your OTP is 482913. Do not share"))
    assertTrue(PasscodeFilter.isPasscode("TAC 123456 for transfer of RM50.00"))
    assertTrue(PasscodeFilter.isPasscode("Kod pengesahan anda ialah 7788"))
  }

  @Test
  fun ignoresNonPasscodeNotifications() {
    assertFalse(
      PasscodeFilter.isPasscode("You spent RM12.50 at GRAB* FOOD on card ending 1234")
    )
    assertFalse(PasscodeFilter.isPasscode("Your OTP request was cancelled"))
    assertFalse(PasscodeFilter.isPasscode("Received RM100.00 from ALI"))
  }
}
