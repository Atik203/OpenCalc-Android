package app.opencalc.calculator;

import java.util.ArrayList;
import java.util.List;

/**
 * Pure-Java haptic policy resolver (v2.4.0).
 *
 * Selects an ordered fallback chain from Android's core haptic APIs so the
 * engine works across OEM skins (Xiaomi/HyperOS, Samsung, OPPO/ColorOS,
 * vivo/OriginOS, Honor/MagicOS, stock/Pixel, Transsion budget devices, ...)
 * without brand-specific hardcoding.
 *
 * No Android imports: unit-testable on the JVM.
 */
final class HapticPolicy {

    static final String KIND_TICK = "tick";
    static final String KIND_CLICK = "click";
    static final String KIND_HEAVY = "heavy";
    static final String KIND_CONFIRM = "confirm";
    static final String KIND_REJECT = "reject";

    private HapticPolicy() {}

    static final class Caps {
        final boolean hasVibrator;
        final boolean hasAmplitudeControl;
        final boolean supportsClickPrimitive;
        final boolean supportsTickPrimitive;
        final int sdkInt;

        Caps(
                boolean hasVibrator,
                boolean hasAmplitudeControl,
                boolean supportsClickPrimitive,
                boolean supportsTickPrimitive,
                int sdkInt
        ) {
            this.hasVibrator = hasVibrator;
            this.hasAmplitudeControl = hasAmplitudeControl;
            this.supportsClickPrimitive = supportsClickPrimitive;
            this.supportsTickPrimitive = supportsTickPrimitive;
            this.sdkInt = sdkInt;
        }
    }

    enum Path {
        PRIMITIVE("primitive"),
        VIEW("view"),
        PREDEFINED("predefined"),
        ONE_SHOT("oneShot"),
        NONE("none");

        final String id;

        Path(String id) {
            this.id = id;
        }
    }

    enum Semantic {
        KEYBOARD_TAP,
        VIRTUAL_KEY,
        LONG_PRESS,
        CONFIRM,
        REJECT
    }

    static final class Plan {
        final Path path;
        final Semantic semantic;
        final String primitive; // "click" | "tick"
        final float scale;
        final String predefined; // "tick" | "click" | "heavy_click" | "double_click"
        final long durationMs;
        final int amplitude; // 1..255 (full 255 for amplitude-less ERM motors)

        private Plan(
                Path path,
                Semantic semantic,
                String primitive,
                float scale,
                String predefined,
                long durationMs,
                int amplitude
        ) {
            this.path = path;
            this.semantic = semantic;
            this.primitive = primitive;
            this.scale = scale;
            this.predefined = predefined;
            this.durationMs = durationMs;
            this.amplitude = amplitude;
        }

        static Plan primitive(String primitive, float scale) {
            return new Plan(Path.PRIMITIVE, null, primitive, scale, null, 0, 0);
        }

        static Plan view(Semantic semantic) {
            return new Plan(Path.VIEW, semantic, null, 0f, null, 0, 0);
        }

        static Plan predefined(String effect) {
            return new Plan(Path.PREDEFINED, null, null, 0f, effect, 0, 0);
        }

        static Plan oneShot(long durationMs, int amplitude) {
            return new Plan(Path.ONE_SHOT, null, null, 0f, null, durationMs, amplitude);
        }
    }

    static String normalizeKind(String raw) {
        if (raw == null) return KIND_CLICK;
        String k = raw.trim().toLowerCase();
        if (KIND_TICK.equals(k)) return KIND_TICK;
        if (KIND_CLICK.equals(k)) return KIND_CLICK;
        if (KIND_HEAVY.equals(k)) return KIND_HEAVY;
        if (KIND_CONFIRM.equals(k)) return KIND_CONFIRM;
        if (KIND_REJECT.equals(k)) return KIND_REJECT;
        return KIND_CLICK;
    }

    static int clampStrength(int raw) {
        return Math.max(1, Math.min(5, raw));
    }

    /**
     * Ordered fallback chain for one tap. Empty list means no haptics possible.
     * The caller plays plans in order and stops at the first path that reports
     * success (Vibrator calls have no callback, so they count as sent).
     */
    static List<Plan> chainFor(String kindRaw, int strengthRaw, Caps caps) {
        List<Plan> out = new ArrayList<>();
        if (caps == null || !caps.hasVibrator) return out;

        String kind = normalizeKind(kindRaw);
        int strength = clampStrength(strengthRaw);
        boolean alert = KIND_CONFIRM.equals(kind) || KIND_REJECT.equals(kind);
        boolean canPredefined = caps.sdkInt >= 29;

        Plan oneShot = caps.hasAmplitudeControl
                ? Plan.oneShot(amplitudeDurationMs(kind, strength), amplitudeLevel(kind, strength))
                : Plan.oneShot(ermDurationMs(kind, strength), 255);

        if (alert) {
            // Result / error cues: OEM-tuned semantic feedback first, then
            // predefined, then a direct one-shot (the most universal fallback).
            out.add(Plan.view(semanticFor(kind, caps.sdkInt)));
            if (canPredefined) out.add(Plan.predefined(predefinedFor(kind)));
            out.add(oneShot);
            return out;
        }

        // Rich composition on devices that advertise the required primitives.
        // Every primitive used is checked first: an unsupported primitive makes
        // the whole composition silently fail.
        boolean hasRichPrimitive = false;
        if (caps.sdkInt >= 30) {
            boolean wantsTick = KIND_TICK.equals(kind);
            boolean supported = wantsTick ? caps.supportsTickPrimitive : caps.supportsClickPrimitive;
            if (supported) {
                out.add(Plan.primitive(wantsTick ? "tick" : "click", primitiveScale(kind, strength)));
                hasRichPrimitive = true;
            }
        }

        if (hasRichPrimitive) {
            // Fall back to OEM semantic feedback, then direct one-shot, then predefined.
            out.add(Plan.view(semanticFor(kind, caps.sdkInt)));
            out.add(oneShot);
            if (canPredefined) out.add(Plan.predefined(predefinedFor(kind)));
            return out;
        }

        if (caps.hasAmplitudeControl) {
            // Amplitude-capable devices (linear motors): scale strength directly.
            out.add(oneShot);
            if (canPredefined) out.add(Plan.predefined(predefinedFor(kind)));
            out.add(Plan.view(semanticFor(kind, caps.sdkInt)));
            return out;
        }

        // Vibrator-only / ERM devices (Redmi/POCO budget, Tecno/Infinix/itel,
        // entry Samsung/OPPO/vivo, ...): a single full-strength pulse with an
        // ERM-safe duration is the most reliable core-OS path. Keep OEM semantic
        // feedback and predefined effects as fallbacks.
        out.add(oneShot);
        out.add(Plan.view(semanticFor(kind, caps.sdkInt)));
        if (canPredefined) out.add(Plan.predefined(predefinedFor(kind)));
        return out;
    }

    static Semantic semanticFor(String kindRaw, int sdkInt) {
        String kind = normalizeKind(kindRaw);
        if (KIND_TICK.equals(kind)) return Semantic.KEYBOARD_TAP;
        if (KIND_HEAVY.equals(kind)) return Semantic.LONG_PRESS;
        if (KIND_CONFIRM.equals(kind)) {
            return sdkInt >= 30 ? Semantic.CONFIRM : Semantic.VIRTUAL_KEY;
        }
        if (KIND_REJECT.equals(kind)) {
            return sdkInt >= 30 ? Semantic.REJECT : Semantic.LONG_PRESS;
        }
        return Semantic.VIRTUAL_KEY;
    }

    static String predefinedFor(String kindRaw) {
        String kind = normalizeKind(kindRaw);
        if (KIND_TICK.equals(kind)) return "tick";
        if (KIND_HEAVY.equals(kind)) return "heavy_click";
        if (KIND_CONFIRM.equals(kind)) return "click";
        if (KIND_REJECT.equals(kind)) return "double_click";
        return "click";
    }

    /** Strength 1..5 maps to a primitive scale 0.45..1.0. */
    static float primitiveScale(String kindRaw, int strengthRaw) {
        String kind = normalizeKind(kindRaw);
        int strength = clampStrength(strengthRaw);
        float t = (strength - 1) / 4.0f;
        float base = 0.45f + 0.55f * t;
        if (KIND_HEAVY.equals(kind)) base = Math.min(1.0f, base + 0.2f);
        if (KIND_TICK.equals(kind)) base = Math.max(0.35f, base * 0.9f);
        return Math.max(0.05f, Math.min(1.0f, base));
    }

    static long amplitudeDurationMs(String kindRaw, int strengthRaw) {
        String kind = normalizeKind(kindRaw);
        int strength = clampStrength(strengthRaw);
        double t = (strength - 1) / 4.0;
        double ms;
        if (KIND_TICK.equals(kind)) ms = 8.0 + 7.0 * t;
        else if (KIND_HEAVY.equals(kind) || KIND_REJECT.equals(kind)) ms = 24.0 + 14.0 * t;
        else ms = 15.0 + 12.0 * t;
        return Math.max(1L, Math.round(ms));
    }

    static int amplitudeLevel(String kindRaw, int strengthRaw) {
        String kind = normalizeKind(kindRaw);
        int strength = clampStrength(strengthRaw);
        double t = (strength - 1) / 4.0;
        double amp;
        if (KIND_TICK.equals(kind)) amp = 45 + 95 * t;
        else if (KIND_HEAVY.equals(kind) || KIND_REJECT.equals(kind)) amp = 150 + 105 * t;
        else if (KIND_CONFIRM.equals(kind)) amp = 140 + 115 * t;
        else amp = 110 + 145 * t;
        return Math.max(1, Math.min(255, (int) Math.round(amp)));
    }

    /**
     * Full-strength, longer pulses for ERM / amplitude-less budget motors.
     * 22 ms tick / 30 ms click / 45 ms heavy / 40 ms confirm / 55 ms reject at
     * strength 3, scaled 0.8x..1.2x by strength.
     */
    static long ermDurationMs(String kindRaw, int strengthRaw) {
        String kind = normalizeKind(kindRaw);
        int strength = clampStrength(strengthRaw);
        double base;
        if (KIND_TICK.equals(kind)) base = 22.0;
        else if (KIND_HEAVY.equals(kind)) base = 45.0;
        else if (KIND_CONFIRM.equals(kind)) base = 40.0;
        else if (KIND_REJECT.equals(kind)) base = 55.0;
        else base = 30.0;
        double factor = 0.8 + 0.1 * (strength - 1); // 0.8 .. 1.2
        long ms = Math.round(base * factor);
        return Math.max(16L, Math.min(70L, ms));
    }
}
