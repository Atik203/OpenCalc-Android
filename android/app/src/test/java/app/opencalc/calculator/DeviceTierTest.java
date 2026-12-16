package app.opencalc.calculator;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/**
 * JVM unit tests for the pure-Java device performance-tier classifier (v2.4.0).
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
                webViewMajor
        );
    }

    @Test
    public void redmi14cLikeFourGbDeviceIsLite() {
        // Helio G81-Ultra / MT6769, ~3.7 GB visible RAM, Android 14, modern WebView.
        DeviceTier.Signals s = signals(false, 3700, 256, 8, 34, 0, "MT6769", "Mediatek", "mt6769", 130);
        assertTrue(DeviceTier.isLite(s));
    }

    @Test
    public void redmi14cSixGbVariantIsStillLiteViaBudgetSoc() {
        DeviceTier.Signals s = signals(false, 5800, 256, 8, 34, 33, "Helio G81", "Mediatek", "mt6769", 130);
        assertTrue(DeviceTier.isLite(s));
    }

    @Test
    public void flagshipEightGbIsStandard() {
        DeviceTier.Signals s = signals(false, 7800, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130);
        assertFalse(DeviceTier.isLite(s));
    }

    @Test
    public void eightGbHelioDeviceIsLiteButTwelveGbIsStandard() {
        // Redmi Note 14 4G-class device: MT6789 / Helio G99 with ~7.8 GB visible RAM.
        DeviceTier.Signals eightGb = signals(false, 7640, 256, 8, 36, 34, "MT6789", "Mediatek", "mt6789", 158);
        assertTrue(DeviceTier.isLite(eightGb));
        // Soft SoC hints must not downgrade 12 GB devices.
        DeviceTier.Signals twelveGb = signals(false, 11500, 512, 8, 34, 34, "Helio G99", "Mediatek", "mt6789", 130);
        assertFalse(DeviceTier.isLite(twelveGb));
    }

    @Test
    public void hardSignalsTriggerLite() {
        DeviceTier.Signals base = signals(false, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130);
        assertTrue(DeviceTier.isLite(signals(true, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertTrue(DeviceTier.isLite(signals(false, 3700, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertTrue(DeviceTier.isLite(signals(false, 8192, 512, 4, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertTrue(DeviceTier.isLite(signals(false, 8192, 512, 8, 30, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertTrue(DeviceTier.isLite(signals(false, 8192, 512, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 90)));
        assertTrue(DeviceTier.isLite(signals(false, 8192, 192, 8, 34, 34, "SM8650", "Qualcomm", "qcom", 130)));
        assertFalse(DeviceTier.isLite(base));
    }

    @Test
    public void mediantekMidrangeAndOldPerformanceClassRules() {
        // Dimensity 7300 6 GB is a mid-range standard device (not in budget list).
        assertFalse(DeviceTier.isLite(signals(false, 5800, 256, 8, 34, 34, "Dimensity 7300", "Mediatek", "mt6878", 130)));
        // Old performance class 30 with 6 GB -> lite.
        assertTrue(DeviceTier.isLite(signals(false, 5800, 256, 8, 34, 30, "SM7325", "Qualcomm", "qcom", 130)));
        // Old performance class 30 with 12 GB -> not lite via that rule.
        assertFalse(DeviceTier.isLite(signals(false, 11500, 512, 8, 34, 30, "SM8350", "Qualcomm", "qcom", 130)));
    }

    @Test
    public void budgetSocPatternsMatchEntryFamiliesOnly() {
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
