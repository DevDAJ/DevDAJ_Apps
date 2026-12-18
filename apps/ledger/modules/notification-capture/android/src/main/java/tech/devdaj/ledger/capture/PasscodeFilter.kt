package tech.devdaj.ledger.capture

object PasscodeFilter {
  private val KEYWORDS = listOf(
    "otp",
    "tac",
    "passcode",
    "one-time",
    "one time",
    "verification code",
    "security code",
    "kod pengesahan",
    "pin",
  )

  private val keywordPattern = Regex(
    "\\b(?:${KEYWORDS.joinToString("|") { Regex.escape(it) }})\\b",
    RegexOption.IGNORE_CASE,
  )

  private val codePattern = Regex("(?<!\\d)\\d{4,8}(?!\\d)")

  fun isPasscode(text: String): Boolean {
    return keywordPattern.containsMatchIn(text) && codePattern.containsMatchIn(text)
  }
}
