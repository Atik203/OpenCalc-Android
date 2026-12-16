package app.opencalc.calculator;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/**
 * JVM unit tests for the pure-Java device performance-tier classifier
 * (Auto -> Lite / Balanced / High, v2.6.0).
 */
public class DeviceTierTest {

    private static DeviceTier.Signals signals(
            boolean lowRam,
            int totalMemMb,
            int memoryClassMb,
            int cores,
            int sdkInt,
            int mediaPerf,
            String socModel,
            String socManufacturer,
            String hardware,
            int webViewMajor
    ) {
        return signals(
                lowRam,
                totalMemMb,
                memoryClassMb,
                cores,
                sdkInt,
                mediaPerf,
                socModel,
                socManufacturer,
                hardware,
                webViewMajor,
                "",
                ""
        );
    }

    private static DeviceTier.Signals signals(
            boolean lowRam,
            int totalMemMb,
            int memoryClassMb,
            int cores,
            int sdkInt,
            int mediaPerf,
            String socModel,
            String socManufacturer,
            String hardware,
            int webViewMajor,
            String gpuRenderer,
            String gpuVendor
    ) {
        return new DeviceTier.Signals(
                lowRam,
                totalMemMb,
                memoryClassMb,
                cores,
                sdkInt,
                mediaPerf,
                socModel,
                socManufacturer,
                hardware,
                webViewMajor,
                gpuRenderer,
                gpuVendor
        );
    }

    @Test
    public void redmi14cLikeFourGbDeviceIsLite() {
        // Helio G81-Ultra / MT6769, ~3.7 GB visible RAM, Android 14, modern WebView.
        DeviceTier.Signals s = signals(false, 3700, 256, 8, 34, 0, "MT6769", "Mediatek", "mt6769", 130);
        assertEquals("lite", DeviceTier.tier(s));
    }

    @Test
    public void redmi14cSixGbVariantIsStillLiteViaBudgetSoc() {
        DeviceTier.Signals s = signals(false, 5800, 256, 8, 34, 33, "Helio G81", "Mediatek", "mt6769", 130);
        assertEquals("lite", DeviceTier.tier(s));
    }

    @Test
    public void flagshipEightGbIsHigh() {
        DeviceTier.Signals s = signals(
                false, 7800, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130,
                "Adreno (TM) 750", "Qualcomm"
        );
        assertEquals("high", DeviceTier.tier(s));
    }

    @Test
    public void eightGbHelioDeviceIsLiteButTwelveGbIsBalanced() {
        // Redmi Note 14 4G-class device: MT6789 / Helio G99 with ~7.8 GB visible RAM.
        DeviceTier.Signals eightGb = signals(false, 7640, 256, 8, 36, 34, "MT6789", "Mediatek", "mt6789", 158);
        assertEquals("lite", DeviceTier.tier(eightGb));
        // Soft SoC hints must not downgrade 12 GB devices to Lite.
        DeviceTier.Signals twelveGb = signals(false, 11500, 512, 8, 34, 34, "Helio G99", "Mediatek", "mt6789", 130);
        assertEquals("balanced", DeviceTier.tier(twelveGb));
    }

    @Test
    public void vivoX300ProLikeFlagshipIsHigh() {
        // Dimensity 9500 / MT6993, 16 GB, Android 17, modern WebView.
        DeviceTier.Signals s = signals(
                false, 15800, 512, 8, 37, 36, "MT6993", "Mediatek", "mt6993", 140,
                "Mali-G1-Ultra MC12", "ARM"
        );
        assertEquals("high", DeviceTier.tier(s));
        // Also matched by marketing SoC name.
        DeviceTier.Signals named = signals(
                false, 15800, 512, 8, 37, 36, "Dimensity 9500", "Mediatek", "mt6993", 140,
                "Mali-G1-Ultra MC12", "ARM"
        );
        assertEquals("high", DeviceTier.tier(named));
    }

    @Test
    public void midrangeAndOlderFlagshipAreBalanced() {
        // Dimensity 7300 6 GB / 8 GB mid-range -> Balanced (not Lite, not High).
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(false, 5800, 256, 8, 34, 34, "Dimensity 7300", "Mediatek", "mt6878", 130))
        );
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(false, 7800, 512, 8, 36, 34, "MT6878", "Mediatek", "mt6878", 140))
        );
        // Older flagship (Snapdragon 888 / 8 GB / Android 13) -> Balanced.
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(false, 7800, 512, 8, 33, 33, "SM8350", "Qualcomm", "qcom", 120))
        );
        // 6 GB Snapdragon 7-series -> Balanced.
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(false, 5800, 256, 8, 34, 34, "SM7435", "Qualcomm", "qcom", 130))
        );
    }

    @Test
    public void hardLowEndSignalsTriggerLite() {
        DeviceTier.Signals base = signals(false, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130);
        assertEquals("high", DeviceTier.tier(base));
        assertEquals("lite", DeviceTier.tier(signals(true, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertEquals("lite", DeviceTier.tier(signals(false, 3700, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertEquals("lite", DeviceTier.tier(signals(false, 8192, 512, 4, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertEquals("lite", DeviceTier.tier(signals(false, 8192, 512, 8, 30, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertEquals("lite", DeviceTier.tier(signals(false, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 90)));
        assertEquals("lite", DeviceTier.tier(signals(false, 8192, 192, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertEquals("balanced", DeviceTier.tier(signals(false, 5900, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
    }

    @Test
    public void oldPerformanceClassRulesApply() {
        // Old performance class 30 with 6 GB -> lite.
        assertEquals(
                "lite",
                DeviceTier.tier(signals(false, 5800, 256, 8, 34, 30, "SM7325", "Qualcomm", "qcom", 130))
        );
        // Old performance class 30 with 12 GB -> not lite via that rule; Balanced.
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(false, 11500, 512, 8, 34, 30, "SM8350", "Qualcomm", "qcom", 130))
        );
    }

    @Test
    public void gpuSignalsInfluenceTier() {
        // Weak GPU + <= 6 GB -> Lite.
        assertEquals(
                "lite",
                DeviceTier.tier(signals(
                        false, 5800, 256, 8, 34, 34, "SM6225", "Qualcomm", "qcom", 130,
                        "Adreno (TM) 506", "Qualcomm"
                ))
        );
        // Weak GPU blocks High even with a flagship SoC string.
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(
                        false, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130,
                        "Adreno (TM) 505", "Qualcomm"
                ))
        );
        // Modern GPU + flagship SoC -> High.
        assertEquals(
                "high",
                DeviceTier.tier(signals(
                        false, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130,
                        "Adreno (TM) 750", "Qualcomm"
                ))
        );
        assertTrue(DeviceTier.isWeakGpu("Mali-T720"));
        assertTrue(DeviceTier.isWeakGpu("Adreno (TM) 505"));
        assertFalse(DeviceTier.isWeakGpu("Mali-G715"));
        assertFalse(DeviceTier.isWeakGpu(""));
    }

    @Test
    public void unknownSocFallsBackToPerformanceClassAndApiChecks() {
        // No SoC string + recent performance class -> High.
        assertEquals(
                "high",
                DeviceTier.tier(signals(false, 8192, 512, 8, 34, 34, "", "", "", 130))
        );
        // No SoC string + old performance class -> Balanced.
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(false, 8192, 512, 8, 34, 33, "", "", "", 130))
        );
        // Old Android / old WebView blocks High even for flagship SoC.
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(false, 8192, 512, 8, 32, 34, "SM8650", "Qualcomm", "qcom", 130))
        );
        assertEquals(
                "balanced",
                DeviceTier.tier(signals(false, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 105))
        );
    }

    @Test
    public void budgetAndFlagshipSocPatternsMatchExpectedFamilies() {
        assertTrue(DeviceTier.isBudgetSoc("MT6769V/CU", "Mediatek", "mt6769"));
        assertTrue(DeviceTier.isBudgetSoc("Helio G81-Ultra", "Mediatek", "mt6769"));
        assertTrue(DeviceTier.isBudgetSoc("Unisoc T606", "Unisoc", "ums9230"));
        assertTrue(DeviceTier.isBudgetSoc("Spreadtrum SC9863A", "Spreadtrum", "sp9863a"));
        assertTrue(DeviceTier.isBudgetSoc("Snapdragon 4 Gen 2", "Qualcomm", "parrot"));
        assertTrue(DeviceTier.isBudgetSoc("SM4250", "Qualcomm", "trinket"));
        assertTrue(DeviceTier.isBudgetSoc("Exynos 850", "samsung", "exynos850"));
        assertTrue(DeviceTier.isBudgetSoc("Dimensity 700", "Mediatek", "mt6833"));
        assertFalse(DeviceTier.isBudgetSoc("SM8650", "Qualcomm", "qcom"));
        assertFalse(DeviceTier.isBudgetSoc("Dimensity 9300", "Mediatek", "mt6989"));
        assertFalse(DeviceTier.isBudgetSoc("Exynos 2400", "samsung", "exynos2400"));
        assertFalse(DeviceTier.isBudgetSoc("", "", ""));

        assertTrue(DeviceTier.isFlagshipSoc("SM8650", "Qualcomm", "qcom"));
        assertTrue(DeviceTier.isFlagshipSoc("Snapdragon 8 Elite", "Qualcomm", "sun"));
        assertTrue(DeviceTier.isFlagshipSoc("MT6989", "Mediatek", "mt6989"));
        assertTrue(DeviceTier.isFlagshipSoc("Dimensity 9300", "Mediatek", "mt6989"));
        assertTrue(DeviceTier.isFlagshipSoc("Tensor G4", "Google", "zumapro"));
        assertTrue(DeviceTier.isFlagshipSoc("Exynos 2400", "samsung", "exynos2400"));
        assertTrue(DeviceTier.isFlagshipSoc("Kirin 9010", "HUAWEI", "kirin9010"));
        assertFalse(DeviceTier.isFlagshipSoc("MT6878", "Mediatek", "mt6878"));
        assertFalse(DeviceTier.isFlagshipSoc("SM7325", "Qualcomm", "qcom"));
        assertFalse(DeviceTier.isFlagshipSoc("", "", ""));
    }

    @Test
    public void parsesWebViewMajorVersionSafely() {
        assertEquals(120, DeviceTier.parseMajorVersion("120.0.6099.144"));
        assertEquals(4, DeviceTier.parseMajorVersion("4.0.4"));
        assertEquals(0, DeviceTier.parseMajorVersion("abc"));
        assertEquals(0, DeviceTier.parseMajorVersion(""));
        assertEquals(0, DeviceTier.parseMajorVersion(null));
    }
}
