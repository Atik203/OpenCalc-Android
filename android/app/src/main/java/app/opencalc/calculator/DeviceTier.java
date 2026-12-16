package app.opencalc.calculator;

import java.util.Locale;

/**
 * Pure-Java device performance-tier classifier (v2.4.0).
 *
 * Uses Android capability/spec signals (no brand allowlists and no region
 * assumptions; Chinese and global ROMs with the same hardware classify the
 * same). The result drives the web shell's automatic "lite" rendering mode.
 */
final class DeviceTier {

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
        }

        private static String safe(String value) {
            return value == null ? "" : value;
        }
    }

    static boolean isLite(Signals s) {
        if (s == null) return false;

        // Hard budget/old-device signals.
        if (s.lowRam) return true;
        if (s.totalMemMb > 0 && s.totalMemMb <= 4096) return true;
        if (s.cores > 0 && s.cores <= 4) return true;
        if (s.sdkInt > 0 && s.sdkInt <= 30) return true;
        if (s.memoryClassMb > 0 && s.memoryClassMb <= 192) return true;
        if (s.webViewMajor > 0 && s.webViewMajor < 100) return true;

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
        // carrying one of these strings is still "standard".
        boolean budgetSoc = isBudgetSoc(s.socModel, s.socManufacturer, s.hardware);
        if (budgetSoc && (s.totalMemMb == 0 || s.totalMemMb <= 8192)) return true;

        return false;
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
