package app.opencalc.calculator;

import java.util.Locale;

/**
 * Pure-Java device performance-tier classifier (v2.4.0; Lite/Balanced/High in v2.6.0).
 *
 * Uses Android capability/spec signals (RAM, low-RAM flag, cores, API level,
 * media performance class, WebView version, GPU renderer/vendor and soft SoC
 * hints; no brand allowlists and no region assumptions; Chinese and global ROMs
 * with the same hardware classify the same):
 *
 *   "lite"     - budget/old/low-RAM devices; absolute-optimized flat static UI
 *   "balanced" - midrange / older flagships; static chassis bitmap + normal shell motion
 *   "high"     - modern flagship-class hardware; glossy live DOM + full effects
 */
final class DeviceTier {

    static final String TIER_LITE = "lite";
    static final String TIER_BALANCED = "balanced";
    static final String TIER_HIGH = "high";

    private DeviceTier() {}

    static final class Signals {
        final boolean lowRam;
        final int totalMemMb;
        final int memoryClassMb;
        final int cores;
        final int sdkInt;
        final int mediaPerformanceClass;
        final String socModel;
        final String socManufacturer;
        final String hardware;
        final int webViewMajor;
        final String gpuRenderer;
        final String gpuVendor;

        Signals(
                boolean lowRam,
                int totalMemMb,
                int memoryClassMb,
                int cores,
                int sdkInt,
                int mediaPerformanceClass,
                String socModel,
                String socManufacturer,
                String hardware,
                int webViewMajor
        ) {
            this(
                    lowRam,
                    totalMemMb,
                    memoryClassMb,
                    cores,
                    sdkInt,
                    mediaPerformanceClass,
                    socModel,
                    socManufacturer,
                    hardware,
                    webViewMajor,
                    "",
                    ""
            );
        }

        Signals(
                boolean lowRam,
                int totalMemMb,
                int memoryClassMb,
                int cores,
                int sdkInt,
                int mediaPerformanceClass,
                String socModel,
                String socManufacturer,
                String hardware,
                int webViewMajor,
                String gpuRenderer,
                String gpuVendor
        ) {
            this.lowRam = lowRam;
            this.totalMemMb = Math.max(0, totalMemMb);
            this.memoryClassMb = Math.max(0, memoryClassMb);
            this.cores = Math.max(0, cores);
            this.sdkInt = Math.max(0, sdkInt);
            this.mediaPerformanceClass = Math.max(0, mediaPerformanceClass);
            this.socModel = safe(socModel);
            this.socManufacturer = safe(socManufacturer);
            this.hardware = safe(hardware);
            this.webViewMajor = Math.max(0, webViewMajor);
            this.gpuRenderer = safe(gpuRenderer);
            this.gpuVendor = safe(gpuVendor);
        }

        private static String safe(String value) {
            return value == null ? "" : value;
        }
    }

    /** Resolves the Auto performance tier: "lite", "balanced" or "high". */
    static String tier(Signals s) {
        if (s == null) return TIER_HIGH;
        if (isLite(s)) return TIER_LITE;
        if (isHighEnd(s)) return TIER_HIGH;
        return TIER_BALANCED;
    }

    /** True when a device falls into the absolute-optimized Lite tier. */
    static boolean isLite(Signals s) {
        if (s == null) return false;

        // Hard budget/old-device signals.
        if (s.lowRam) return true;
        if (s.totalMemMb > 0 && s.totalMemMb <= 4096) return true;
        if (s.cores > 0 && s.cores <= 4) return true;
        if (s.sdkInt > 0 && s.sdkInt <= 30) return true;
        if (s.memoryClassMb > 0 && s.memoryClassMb <= 192) return true;
        if (s.webViewMajor > 0 && s.webViewMajor < 100) return true;

        // Very weak/old GPU families with <= 6 GB RAM.
        if (isWeakGpu(s.gpuRenderer) && (s.totalMemMb == 0 || s.totalMemMb <= 6144)) {
            return true;
        }

        // Android 11/12 performance-class devices with <= 6 GB RAM.
        if (
                s.mediaPerformanceClass > 0 &&
                s.mediaPerformanceClass <= 30 &&
                (s.totalMemMb == 0 || s.totalMemMb <= 6144)
        ) {
            return true;
        }

        // Entry-level SoC families with budget/mid RAM up to 8 GB (e.g. an
        // 8 GB Helio G99 / Redmi Note 14 4G). Soft hint only: a 12 GB flagship
        // carrying one of these strings is still standard/balanced-high.
        boolean budgetSoc = isBudgetSoc(s.socModel, s.socManufacturer, s.hardware);
        if (budgetSoc && (s.totalMemMb == 0 || s.totalMemMb <= 8192)) return true;

        return false;
    }

    /** True for modern flagship-class hardware that should keep High mode. */
    static boolean isHighEnd(Signals s) {
        if (s == null) return false;
        if (s.lowRam) return false;
        if (s.sdkInt > 0 && s.sdkInt < 33) return false;
        if (s.webViewMajor > 0 && s.webViewMajor < 110) return false;
        if (s.cores > 0 && s.cores < 8) return false;
        if (s.totalMemMb > 0 && s.totalMemMb < 7168) return false;
        if (isWeakGpu(s.gpuRenderer)) return false;

        if (isFlagshipSoc(s.socModel, s.socManufacturer, s.hardware)) return true;

        // Devices without a usable SoC string (older APIs/emulators): require
        // a recent Android media performance class as the fallback signal.
        boolean socUnknown = safeLower(s.socModel).isEmpty();
        return socUnknown && s.mediaPerformanceClass >= 34;
    }

    static boolean isBudgetSoc(String socModel, String socManufacturer, String hardware) {
        String text = (
                safeLower(socModel) + " " + safeLower(socManufacturer) + " " + safeLower(hardware)
        ).trim();
        if (text.isEmpty()) return false;
        // MediaTek Helio / entry Dimensity / MT67xx-MT68xx families.
        if (text.contains("helio")) return true;
        if (text.matches(".*\\bmt6[5-7]\\d\\d\\b.*")) return true;
        if (text.matches(".*\\bmt683[35]\\b.*")) return true;
        if (text.matches(".*\\bmt8[37]\\d\\d\\b.*")) return true;
        if (text.contains("dimensity 6") || text.contains("dimensity 700") ||
                text.contains("dimensity 800") || text.contains("dimensity 810")) return true;
        // Unisoc / Spreadtrum entry chips.
        if (text.contains("unisoc") || text.contains("spreadtrum") || text.contains("sc98") ||
                text.matches(".*\\bums\\d+.*") || text.matches(".*\\bt[36]\\d\\d\\b.*")) return true;
        // Budget Snapdragon 2/4 series and older 6-series.
        if (text.contains("snapdragon 2") || text.contains("snapdragon 4") ||
                text.contains("snapdragon 6")) return true;
        if (text.matches(".*\\bsm4\\d\\d\\d.*") || text.matches(".*\\bmsm89\\d\\d.*")) return true;
        // Older/budget Exynos.
        if (text.contains("exynos 7") || text.contains("exynos 850") ||
                text.contains("exynos 8")) return true;
        return false;
    }

    /** Modern flagship SoC family hints (soft; combined with RAM/cores/OS checks). */
    static boolean isFlagshipSoc(String socModel, String socManufacturer, String hardware) {
        String text = (
                safeLower(socModel) + " " + safeLower(socManufacturer) + " " + safeLower(hardware)
        ).trim();
        if (text.isEmpty()) return false;
        // Snapdragon 8 Gen 3/4/5 / 8 Elite (SM8650, SM8750, SM8850, ...).
        if (text.contains("snapdragon 8")) return true;
        if (text.matches(".*\\bsm8[6-9]\\d\\d\\b.*")) return true;
        // Dimensity 9xxx (9000/9200/9300/9400/9500: MT6983/MT6985/MT6989/MT6991/MT6993).
        if (text.contains("dimensity 9")) return true;
        if (text.matches(".*\\bmt69[89]\\d\\b.*")) return true;
        // Google Tensor.
        if (text.contains("tensor")) return true;
        // Exynos 2xxx flagship (2400/2500/2600, ...).
        if (text.matches(".*\\bexynos 2\\d{3}\\b.*")) return true;
        // Huawei/HiSilicon Kirin 9xxx flagship.
        if (text.matches(".*\\bkirin 9\\d{3}\\b.*")) return true;
        return false;
    }

    /** Old/low-end GPU families (Mali-4xx/T6xx/T7xx, Adreno 3xx-5xx). */
    static boolean isWeakGpu(String gpuRenderer) {
        String gpu = safeLower(gpuRenderer).trim();
        if (gpu.isEmpty()) return false;
        if (gpu.contains("mali-4") || gpu.contains("mali-t6") || gpu.contains("mali-t7")) {
            return true;
        }
        if (gpu.contains("adreno (tm) 3") || gpu.contains("adreno (tm) 4") ||
                gpu.contains("adreno (tm) 5")) {
            return true;
        }
        return false;
    }

    /** Parses "120.0.6099.144" -> 120; non-numeric / empty -> 0. */
    static int parseMajorVersion(String versionName) {
        String v = safeLower(versionName).trim();
        if (v.isEmpty()) return 0;
        int end = 0;
        while (end < v.length() && Character.isDigit(v.charAt(end))) end++;
        if (end == 0) return 0;
        try {
            return Integer.parseInt(v.substring(0, end));
        } catch (NumberFormatException ignored) {
            return 0;
        }
    }

    private static String safeLower(String value) {
        return value == null ? "" : value.toLowerCase(Locale.US);
    }
}
