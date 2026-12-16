package app.opencalc.calculator;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/**
 * JVM unit tests for the pure-Java launcher shortcut mapping helper (v2.2.0).
 */
public class ShortcutActionTest {

    @Test
    public void fromAction_mapsKnownShortcutActions() {
        assertEquals("history", ShortcutAction.fromAction(ShortcutAction.ACTION_SHORTCUT_HISTORY));
        assertEquals("quick_switch", ShortcutAction.fromAction(ShortcutAction.ACTION_SHORTCUT_QUICK_SWITCH));
        assertEquals("check_updates", ShortcutAction.fromAction(ShortcutAction.ACTION_SHORTCUT_CHECK_UPDATES));
        assertEquals(
                "app.opencalc.calculator.action.SHORTCUT_HISTORY",
                ShortcutAction.ACTION_SHORTCUT_HISTORY
        );
    }

    @Test
    public void fromAction_returnsNullForUnknownOrMissingActions() {
        assertNull(ShortcutAction.fromAction(null));
        assertNull(ShortcutAction.fromAction(""));
        assertNull(ShortcutAction.fromAction("android.intent.action.MAIN"));
        assertNull(ShortcutAction.fromAction("app.opencalc.calculator.action.SHORTCUT_UNKNOWN"));
        // Case-sensitive, like Android intent actions.
        assertNull(ShortcutAction.fromAction("app.opencalc.calculator.action.shortcut_history"));
    }

    @Test
    public void fromExtra_acceptsNormalizedIdsAndActions() {
        assertEquals("history", ShortcutAction.fromExtra("history"));
        assertEquals("quick_switch", ShortcutAction.fromExtra("  QUICK_SWITCH  "));
        assertEquals("check_updates", ShortcutAction.fromExtra("Check_Updates"));
        assertEquals("history", ShortcutAction.fromExtra(ShortcutAction.ACTION_SHORTCUT_HISTORY));
        assertNull(ShortcutAction.fromExtra(null));
        assertNull(ShortcutAction.fromExtra("   "));
        assertNull(ShortcutAction.fromExtra("unknown"));
        assertNull(ShortcutAction.fromExtra("history; rm -rf"));
    }

    @Test
    public void normalize_acceptsIdsAndActionStringsAndRejectsUnknown() {
        assertEquals("history", ShortcutAction.normalize("history"));
        assertEquals("quick_switch", ShortcutAction.normalize(ShortcutAction.ACTION_SHORTCUT_QUICK_SWITCH));
        assertEquals("check_updates", ShortcutAction.normalize(" check_updates "));
        assertNull(ShortcutAction.normalize(null));
        assertNull(ShortcutAction.normalize(""));
        assertNull(ShortcutAction.normalize("bogus"));
        assertNull(ShortcutAction.normalize("app.opencalc.calculator.action.OTHER"));
    }

    @Test
    public void fromIntent_prefersKnownActionAndFallsBackToExtra() {
        assertEquals(
                "history",
                ShortcutAction.fromIntent(ShortcutAction.ACTION_SHORTCUT_HISTORY, "quick_switch")
        );
        assertEquals(
                "check_updates",
                ShortcutAction.fromIntent("android.intent.action.MAIN", "check_updates")
        );
        assertEquals(
                "quick_switch",
                ShortcutAction.fromIntent(null, "quick_switch")
        );
        assertEquals(
                "check_updates",
                ShortcutAction.fromIntent(ShortcutAction.ACTION_SHORTCUT_CHECK_UPDATES, null)
        );
        assertNull(ShortcutAction.fromIntent("android.intent.action.MAIN", null));
        assertNull(ShortcutAction.fromIntent(null, null));
        assertNull(ShortcutAction.fromIntent("unknown", "also-unknown"));
    }

    @Test
    public void isValid_onlyAcceptsNormalizedIds() {
        assertTrue(ShortcutAction.isValid("history"));
        assertTrue(ShortcutAction.isValid("quick_switch"));
        assertTrue(ShortcutAction.isValid("check_updates"));
        assertFalse(ShortcutAction.isValid(null));
        assertFalse(ShortcutAction.isValid("HISTORY"));
        assertFalse(ShortcutAction.isValid(ShortcutAction.ACTION_SHORTCUT_HISTORY));
        assertFalse(ShortcutAction.isValid(""));
    }

    @Test
    public void extraConstantMatchesShortcutManifestContract() {
        assertEquals(
                "app.opencalc.calculator.extra.SHORTCUT_ACTION",
                ShortcutAction.EXTRA_SHORTCUT_ACTION
        );
    }
}
