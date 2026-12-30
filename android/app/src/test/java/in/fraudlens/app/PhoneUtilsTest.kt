package `in`.fraudlens.app

import `in`.fraudlens.app.util.PhoneUtils
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class PhoneUtilsTest {
    @Test
    fun normalizesIndianNumbersToE164() {
        assertEquals("+919876543210", PhoneUtils.normalizeE164("9876543210"))
        assertEquals("+919876543210", PhoneUtils.normalizeE164("09876543210"))
        assertEquals("+919876543210", PhoneUtils.normalizeE164("+91 98765-43210"))
        assertEquals("+919999900001", PhoneUtils.normalizeE164("919999900001"))
    }

    @Test
    fun matchesFlaggedPrefixes() {
        assertNotNull(PhoneUtils.matchFlaggedPrefix("+911409990002"))
        assertNotNull(PhoneUtils.matchFlaggedPrefix("+923001234567"))
        assertNull(PhoneUtils.matchFlaggedPrefix("+919876543210"))
    }
}
