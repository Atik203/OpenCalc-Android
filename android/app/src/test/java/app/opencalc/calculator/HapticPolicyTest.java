package app.opencalc.calculator;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import java.util.List;

import org.junit.Test;

/**
 * JVM unit tests for the pure-Java haptic fallback resolver (v2.4.0).
 */
public class HapticPolicyTest {

    private static HapticPolicy.Caps caps(
            boolean hasVibrator,
            boolean hasAmplitude,
            boolean clickPrimitive,
            boolean tickPrimitive,
            int sdkInt
    ) {
        return new HapticPolicy.Caps(
                hasVibrator,
                hasAmplitude,
                clickPrimitive,
                tickPrimitive,
                sdkInt
        );
    }

    @Test
    public void noVibratorProducesNoChain() {
        HapticPolicy.Caps c = caps(false, false, false, false, 34);
        assertTrue(HapticPolicy.chainFor("click", 3, c).isEmpty());
        assertTrue(HapticPolicy.chainFor("confirm", 3, c).isEmpty());
    }

    @Test
    public void normalizesKindsAndClampsStrength() {
        assertEquals("tick", HapticPolicy.normalizeKind(" TICK "));
        assertEquals("click", HapticPolicy.normalizeKind("nonsense"));
        assertEquals("click", HapticPolicy.normalizeKind(null));
        assertEquals("heavy", HapticPolicy.normalizeKind("heavy"));
        assertEquals("confirm", HapticPolicy.normalizeKind("CONFIRM"));
        assertEquals("reject", HapticPolicy.normalizeKind("Reject"));
        assertEquals(1, HapticPolicy.clampStrength(-5));
        assertEquals(5, HapticPolicy.clampStrength(99));
        assertEquals(3, HapticPolicy.clampStrength(3));
    }

    @Test
    public void semanticMappingIsApiLevelSafe() {
        assertEquals(HapticPolicy.Semantic.KEYBOARD_TAP, HapticPolicy.semanticFor("tick", 34));
        assertEquals(HapticPolicy.Semantic.VIRTUAL_KEY, HapticPolicy.semanticFor("click", 34));
        assertEquals(HapticPolicy.Semantic.LONG_PRESS, HapticPolicy.semanticFor("heavy", 34));
        assertEquals(HapticPolicy.Semantic.CONFIRM, HapticPolicy.semanticFor("confirm", 30));
        assertEquals(HapticPolicy.Semantic.REJECT, HapticPolicy.semanticFor("reject", 30));
        // Below API 30 CONFIRM/REJECT constants do not exist.
        assertEquals(HapticPolicy.Semantic.VIRTUAL_KEY, HapticPolicy.semanticFor("confirm", 29));
        assertEquals(HapticPolicy.Semantic.LONG_PRESS, HapticPolicy.semanticFor("reject", 29));
    }

    @Test
    public void budgetErmDeviceUsesLongFullStrengthPulseThenViewAndPredefined() {
        // Typical Xiaomi/Redmi/Tecno/itel: API 34, no amplitude control, no primitives.
        HapticPolicy.Caps ert = caps(true, false, false, false, 34);
        List<HapticPolicy.Plan> chain = HapticPolicy.chainFor("click", 3, ert);
        assertEquals(3, chain.size());
        assertEquals(HapticPolicy.Path.ONE_SHOT, chain.get(0).path);
        assertEquals(30L, chain.get(0).durationMs);
        assertEquals(255, chain.get(0).amplitude);
        assertEquals(HapticPolicy.Path.VIEW, chain.get(1).path);
        assertEquals(HapticPolicy.Semantic.VIRTUAL_KEY, chain.get(1).semantic);
        assertEquals(HapticPolicy.Path.PREDEFINED, chain.get(2).path);
        assertEquals("click", chain.get(2).predefined);
    }

    @Test
    public void ermDurationsAreLongEnoughToPerceive() {
        HapticPolicy.Caps erm = caps(true, false, false, false, 34);
        assertEquals(22L, firstOneShot("tick", 3, erm).durationMs);
        assertEquals(30L, firstOneShot("click", 3, erm).durationMs);
        assertEquals(45L, firstOneShot("heavy", 3, erm).durationMs);
        assertEquals(40L, firstOneShot("confirm", 3, erm).durationMs);
        assertEquals(55L, firstOneShot("reject", 3, erm).durationMs);
        // Strength scales duration 0.8x..1.2x on ERM motors; always full amplitude.
        assertEquals(18L, firstOneShot("tick", 1, erm).durationMs);
        assertEquals(26L, firstOneShot("tick", 5, erm).durationMs);
        assertEquals(24L, firstOneShot("click", 1, erm).durationMs);
        assertEquals(36L, firstOneShot("click", 5, erm).durationMs);
        HapticPolicy.Plan plan = firstOneShot("click", 5, erm);
        assertEquals(255, plan.amplitude);
    }

    @Test
    public void predefinedEffectNamesAndOrderForAlerts() {
        HapticPolicy.Caps erm = caps(true, false, false, false, 34);
        // Confirm on API 30+ starts with the semantic CONFIRM constant.
        List<HapticPolicy.Plan> confirm = HapticPolicy.chainFor("confirm", 3, erm);
        assertEquals(HapticPolicy.Path.VIEW, confirm.get(0).path);
        assertEquals(HapticPolicy.Semantic.CONFIRM, confirm.get(0).semantic);
        assertEquals(HapticPolicy.Path.PREDEFINED, confirm.get(1).path);
        assertEquals("click", confirm.get(1).predefined);
        assertEquals(40L, confirm.get(2).durationMs);

        List<HapticPolicy.Plan> reject = HapticPolicy.chainFor("reject", 3, erm);
        assertEquals(HapticPolicy.Semantic.REJECT, reject.get(0).semantic);
        assertEquals("double_click", reject.get(1).predefined);
        assertEquals(55L, reject.get(2).durationMs);

        // API 26-28 has no predefined effects.
        HapticPolicy.Caps old = caps(true, false, false, false, 26);
        assertEquals(2, HapticPolicy.chainFor("click", 3, old).size());
        List<HapticPolicy.Plan> oldConfirm = HapticPolicy.chainFor("confirm", 3, old);
        assertEquals(HapticPolicy.Semantic.VIRTUAL_KEY, oldConfirm.get(0).semantic);
        assertEquals(HapticPolicy.Path.ONE_SHOT, oldConfirm.get(1).path);
        List<HapticPolicy.Plan> oldReject = HapticPolicy.chainFor("reject", 3, old);
        assertEquals(HapticPolicy.Semantic.LONG_PRESS, oldReject.get(0).semantic);
    }

    @Test
    public void amplitudeOneShotComesFirstOnCapableApi29DeviceWithoutPrimitives() {
        HapticPolicy.Caps amp = caps(true, true, false, false, 29);
        List<HapticPolicy.Plan> chain = HapticPolicy.chainFor("click", 3, amp);
        assertEquals(3, chain.size());
        assertEquals(HapticPolicy.Path.ONE_SHOT, chain.get(0).path);
        assertEquals(21L, chain.get(0).durationMs);
        assertEquals(183, chain.get(0).amplitude);
        assertEquals(HapticPolicy.Path.PREDEFINED, chain.get(1).path);
        assertEquals("click", chain.get(1).predefined);
        assertEquals(HapticPolicy.Path.VIEW, chain.get(2).path);
        assertEquals(HapticPolicy.Semantic.VIRTUAL_KEY, chain.get(2).semantic);
    }

    @Test
    public void amplitudeOneShotScalesWithStrength() {
        HapticPolicy.Caps amp = caps(true, true, false, false, 28);
        HapticPolicy.Plan tick = firstOneShot("tick", 3, amp);
        assertEquals(12L, tick.durationMs);
        assertEquals(93, tick.amplitude);

        HapticPolicy.Plan click = firstOneShot("click", 3, amp);
        assertEquals(21L, click.durationMs);
        assertEquals(183, click.amplitude);

        HapticPolicy.Plan heavy = firstOneShot("heavy", 3, amp);
        assertEquals(31L, heavy.durationMs);
        assertEquals(203, heavy.amplitude);

        HapticPolicy.Plan confirm = firstOneShot("confirm", 3, amp);
        assertEquals(21L, confirm.durationMs);
        assertEquals(198, confirm.amplitude);

        HapticPolicy.Plan min = firstOneShot("click", 1, amp);
        assertEquals(15L, min.durationMs);
        assertEquals(110, min.amplitude);

        HapticPolicy.Plan max = firstOneShot("click", 5, amp);
        assertEquals(27L, max.durationMs);
        assertEquals(255, max.amplitude);
    }

    @Test
    public void primitivesComeFirstOnlyWhenRequiredPrimitiveIsSupported() {
        HapticPolicy.Caps full = caps(true, true, true, true, 34);
        List<HapticPolicy.Plan> click = HapticPolicy.chainFor("click", 3, full);
        assertEquals(HapticPolicy.Path.PRIMITIVE, click.get(0).path);
        assertEquals("click", click.get(0).primitive);
        assertEquals(0.725f, click.get(0).scale, 0.001f);
        assertEquals(HapticPolicy.Path.VIEW, click.get(1).path);

        List<HapticPolicy.Plan> heavy = HapticPolicy.chainFor("heavy", 3, full);
        assertEquals("click", heavy.get(0).primitive);
        assertEquals(0.925f, heavy.get(0).scale, 0.001f);

        List<HapticPolicy.Plan> tick = HapticPolicy.chainFor("tick", 3, full);
        assertEquals("tick", tick.get(0).primitive);
        assertEquals(0.6525f, tick.get(0).scale, 0.001f);

        // Tick primitive missing -> do not emit a primitive plan for tick.
        HapticPolicy.Caps noTick = caps(true, true, true, false, 34);
        List<HapticPolicy.Plan> fallbackTick = HapticPolicy.chainFor("tick", 3, noTick);
        assertEquals(HapticPolicy.Path.ONE_SHOT, fallbackTick.get(0).path);
        assertEquals(HapticPolicy.Path.PREDEFINED, fallbackTick.get(1).path);
        assertEquals(HapticPolicy.Path.VIEW, fallbackTick.get(2).path);
        assertEquals(HapticPolicy.Semantic.KEYBOARD_TAP, fallbackTick.get(2).semantic);

        // Click primitive missing -> click falls back to amplitude one-shot.
        HapticPolicy.Caps noClick = caps(true, true, false, true, 34);
        List<HapticPolicy.Plan> fallbackClick = HapticPolicy.chainFor("click", 3, noClick);
        assertEquals(HapticPolicy.Path.ONE_SHOT, fallbackClick.get(0).path);

        // API 29 cannot use composition primitives even if capability flags are true.
        HapticPolicy.Caps api29 = caps(true, true, true, true, 29);
        assertEquals(HapticPolicy.Path.ONE_SHOT, HapticPolicy.chainFor("click", 3, api29).get(0).path);
    }

    @Test
    public void alertsStaySemanticFirstEvenOnPrimitiveDevices() {
        HapticPolicy.Caps full = caps(true, true, true, true, 34);
        List<HapticPolicy.Plan> confirm = HapticPolicy.chainFor("confirm", 3, full);
        assertEquals(HapticPolicy.Path.VIEW, confirm.get(0).path);
        assertEquals(HapticPolicy.Semantic.CONFIRM, confirm.get(0).semantic);
        assertEquals(HapticPolicy.Path.PREDEFINED, confirm.get(1).path);
        assertEquals(HapticPolicy.Path.ONE_SHOT, confirm.get(2).path);
        assertNotNull(confirm.get(2));
    }

    private static HapticPolicy.Plan firstOneShot(String kind, int strength, HapticPolicy.Caps c) {
        List<HapticPolicy.Plan> chain = HapticPolicy.chainFor(kind, strength, c);
        for (HapticPolicy.Plan plan : chain) {
            if (plan.path == HapticPolicy.Path.ONE_SHOT) return plan;
        }
        throw new AssertionError("No one-shot plan for " + kind);
    }
}
