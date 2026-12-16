package app.opencalc.calculator;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.math.BigDecimal;
import org.junit.Test;

/**
 * JVM unit tests for the pure-Java widget calculator engine (no Android dependencies).
 */
public class WidgetCalcTest {

    private static final String AC = WidgetCalc.KEY_CLEAR;
    private static final String BACK = WidgetCalc.KEY_BACKSPACE;
    private static final String PCT = WidgetCalc.KEY_PERCENT;
    private static final String DIV = WidgetCalc.KEY_DIVIDE;
    private static final String MUL = WidgetCalc.KEY_MULTIPLY;
    private static final String SUB = WidgetCalc.KEY_SUBTRACT;
    private static final String ADD = WidgetCalc.KEY_ADD;
    private static final String SIGN = WidgetCalc.KEY_SIGN;
    private static final String DOT = WidgetCalc.KEY_DECIMAL;
    private static final String EQ = WidgetCalc.KEY_EQUALS;

    /** Types an unsigned entry digit by digit. */
    private static void type(WidgetCalc c, String number) {
        for (int i = 0; i < number.length(); i++) {
            char ch = number.charAt(i);
            c.press(ch == '.' ? DOT : String.valueOf(ch));
        }
    }

    /** Enters a number, using the ± key for a leading minus sign. */
    private static void enter(WidgetCalc c, String number) {
        if (number.startsWith("-")) {
            type(c, number.substring(1));
            c.press(SIGN);
        } else {
            type(c, number);
        }
    }

    private static WidgetCalc calc(String... keys) {
        WidgetCalc c = new WidgetCalc();
        for (String key : keys) c.press(key);
        return c;
    }

    private static void assertValue(WidgetCalc c, String expected) {
        assertEquals("value", expected, c.displayText());
    }

    private static void assertExpr(WidgetCalc c, String expected) {
        assertEquals("expression", expected, c.expressionText());
    }

    /* ---------------- basic entry ---------------- */

    @Test
    public void initialState_isZero() {
        WidgetCalc c = new WidgetCalc();
        assertValue(c, "0");
        assertExpr(c, "");
        assertFalse(c.isTyping());
        assertFalse(c.isError());
    }

    @Test
    public void digits_replaceLeadingZeros() {
        WidgetCalc c = new WidgetCalc();
        type(c, "0005");
        assertValue(c, "5");

        c.press(AC);
        type(c, "00.5");
        assertValue(c, "0.5");

        c.press(AC);
        c.press("0");
        c.press("0");
        c.press("0");
        assertValue(c, "0");
    }

    @Test
    public void decimalPointRules() {
        WidgetCalc c = new WidgetCalc();
        c.press(DOT);
        assertValue(c, "0.");
        type(c, "5");
        assertValue(c, "0.5");
        c.press(DOT);
        type(c, "2.3");
        assertValue(c, "0.523");

        c.press(AC);
        type(c, "1.2.3");
        assertValue(c, "1.23");

        c.press(AC);
        type(c, "5.");
        assertValue(c, "5.");
        c.press(EQ);
        assertValue(c, "5");
    }

    @Test
    public void inputIsCappedAtTwelveSignificantDigits() {
        WidgetCalc c = new WidgetCalc();
        type(c, "1234567890123");
        assertValue(c, "123456789012");

        c.press(AC);
        type(c, "0.000000000001"); // 13 decimal places but only 1 significant digit
        assertValue(c, "0.000000000001");
    }

    @Test
    public void unknownOrMissingKeysAreIgnored() {
        WidgetCalc c = new WidgetCalc();
        type(c, "42");
        c.press(null);
        c.press("");
        c.press("NOPE");
        assertValue(c, "42");
        assertEquals("", c.expressionText());
    }

    /* ---------------- sign, backspace, clear ---------------- */

    @Test
    public void signToggle_worksWhileTypingAndOnResults() {
        WidgetCalc c = new WidgetCalc();
        c.press("5");
        c.press(SIGN);
        assertValue(c, "-5");
        c.press(SIGN);
        assertValue(c, "5");

        c.press(AC);
        c.press(SIGN);
        assertValue(c, "0"); // ± on zero stays zero

        c.press(AC);
        type(c, "5");
        c.press(ADD);
        type(c, "3");
        c.press(SIGN);
        assertValue(c, "-3");
        c.press(EQ);
        assertValue(c, "2");
        assertExpr(c, "5 + -3 =");

        // Negating a computed result.
        c.press(SIGN);
        assertValue(c, "-2");
        assertFalse(c.isTyping());

        // ± while waiting for the right operand is ignored (left operand stays intact).
        c.press(AC);
        type(c, "9");
        c.press(ADD);
        c.press(SIGN);
        assertValue(c, "9");
        type(c, "1");
        c.press(EQ);
        assertValue(c, "10");
    }

    @Test
    public void backspace_deletesTypedDigitsOnly() {
        WidgetCalc c = new WidgetCalc();
        type(c, "123");
        c.press(BACK);
        assertValue(c, "12");
        c.press(BACK);
        assertValue(c, "1");
        c.press(BACK);
        assertValue(c, "0");
        assertTrue(c.isTyping());

        c.press(AC);
        type(c, "1.5");
        c.press(BACK);
        assertValue(c, "1.");
        c.press(BACK);
        assertValue(c, "1");
        c.press(BACK);
        assertValue(c, "0");

        c.press(AC);
        type(c, "0.");
        c.press(BACK);
        assertValue(c, "0");

        c.press(AC);
        type(c, "5");
        c.press(SIGN);
        assertValue(c, "-5");
        c.press(BACK);
        assertValue(c, "0");

        // Backspace never edits a computed result or a pending left operand.
        c.press(AC);
        type(c, "2");
        c.press(ADD);
        type(c, "3");
        c.press(EQ);
        c.press(BACK);
        assertValue(c, "5");
        c.press(AC);
        type(c, "7");
        c.press(ADD);
        c.press(BACK);
        assertValue(c, "7");
        assertExpr(c, "7 +");
    }

    @Test
    public void clear_resetsEverything() {
        WidgetCalc c = calc("1", "2", ADD, "3", "4");
        assertExpr(c, "12 + 34");
        c.press(AC);
        assertValue(c, "0");
        assertExpr(c, "");
        assertFalse(c.isTyping());

        type(c, "7");
        c.press(ADD);
        type(c, "1");
        c.press(EQ);
        assertValue(c, "8");
        assertExpr(c, "7 + 1 =");
    }

    /* ---------------- chained arithmetic ---------------- */

    @Test
    public void addition_chainedImmediateExecution() {
        WidgetCalc c = new WidgetCalc();
        type(c, "2");
        c.press(ADD);
        type(c, "3");
        assertExpr(c, "2 + 3");
        c.press(EQ);
        assertValue(c, "5");
        assertExpr(c, "2 + 3 =");

        c.press(AC);
        type(c, "2");
        c.press(ADD);
        type(c, "3");
        c.press(MUL);
        assertValue(c, "5"); // (2 + 3) evaluated as soon as × is pressed
        assertExpr(c, "5 ×");
        type(c, "4");
        c.press(EQ);
        assertValue(c, "20");
        assertExpr(c, "5 × 4 =");

        c.press(AC);
        type(c, "10");
        c.press(SUB);
        type(c, "4");
        c.press(DIV);
        type(c, "2");
        c.press(EQ);
        assertValue(c, "3");

        c.press(AC);
        type(c, "8");
        c.press(DIV);
        type(c, "4");
        c.press(MUL);
        type(c, "2");
        c.press(EQ);
        assertValue(c, "4");
    }

    @Test
    public void subtractionWithNegativeResult() {
        WidgetCalc c = new WidgetCalc();
        enter(c, "5");
        c.press(SUB);
        enter(c, "8");
        c.press(EQ);
        assertValue(c, "-3");
        assertExpr(c, "5 \u2212 8 =");
    }

    @Test
    public void negativeNumbersMultiplyAndAdd() {
        WidgetCalc c = new WidgetCalc();
        enter(c, "-3");
        c.press(MUL);
        enter(c, "-2");
        c.press(EQ);
        assertValue(c, "6");

        c.press(AC);
        enter(c, "-5");
        c.press(ADD);
        enter(c, "10");
        c.press(EQ);
        assertValue(c, "5");
    }

    @Test
    public void decimalsNoFloatingPointArtifacts() {
        WidgetCalc c = new WidgetCalc();
        enter(c, "0.1");
        c.press(ADD);
        enter(c, "0.2");
        c.press(EQ);
        assertValue(c, "0.3");

        c.press(AC);
        enter(c, "1.5");
        c.press(MUL);
        enter(c, "2");
        c.press(EQ);
        assertValue(c, "3");

        c.press(AC);
        enter(c, "1.25");
        c.press(ADD);
        enter(c, "2.75");
        c.press(EQ);
        assertValue(c, "4");

        c.press(AC);
        enter(c, "5");
        c.press(SUB);
        enter(c, "0.1");
        c.press(EQ);
        assertValue(c, "4.9");
    }

    @Test
    public void operatorReplacementAndRepeatedOperators() {
        WidgetCalc c = new WidgetCalc();
        type(c, "5");
        c.press(ADD);
        c.press(MUL);
        assertExpr(c, "5 \u00D7");
        type(c, "2");
        c.press(EQ);
        assertValue(c, "10");

        c.press(AC);
        type(c, "5");
        c.press(ADD);
        c.press(SUB);
        type(c, "7");
        c.press(EQ);
        assertValue(c, "-2");
        assertExpr(c, "5 \u2212 7 =");
    }

    @Test
    public void equalsWithoutOperandUsesDisplay() {
        WidgetCalc c = new WidgetCalc();
        type(c, "5");
        c.press(ADD);
        c.press(EQ);
        assertValue(c, "10");
        assertExpr(c, "5 + 5 =");

        c.press(AC);
        type(c, "5");
        c.press(SUB);
        c.press(EQ);
        assertValue(c, "0");

        // "=" with nothing pending just closes the expression.
        c.press(AC);
        type(c, "5");
        c.press(EQ);
        assertValue(c, "5");
        assertExpr(c, "5 =");
        c.press(EQ);
        assertValue(c, "5");
        assertExpr(c, "5 =");
    }

    @Test
    public void digitAfterResultStartsFreshCalculation() {
        WidgetCalc c = new WidgetCalc();
        type(c, "2");
        c.press(ADD);
        type(c, "3");
        c.press(EQ);
        assertValue(c, "5");

        c.press("7");
        assertValue(c, "7");
        assertExpr(c, "");
        c.press(ADD);
        type(c, "1");
        c.press(EQ);
        assertValue(c, "8");
        assertExpr(c, "7 + 1 =");
    }

    /* ---------------- percent ---------------- */

    @Test
    public void percentStandaloneDividesByHundred() {
        WidgetCalc c = new WidgetCalc();
        type(c, "50");
        c.press(PCT);
        assertValue(c, "0.5");
        assertExpr(c, "50%");
        c.press(EQ);
        assertValue(c, "0.5");
        assertExpr(c, "50% =");
        c.press(PCT);
        assertValue(c, "0.005");
        assertExpr(c, "0.5%");
    }

    @Test
    public void percentAddAndSubtractUseLeftOperand() {
        WidgetCalc c = new WidgetCalc();
        type(c, "200");
        c.press(ADD);
        type(c, "10");
        c.press(PCT);
        assertValue(c, "220");
        assertExpr(c, "200 + 10%");
        c.press(EQ);
        assertValue(c, "220");
        assertExpr(c, "200 + 10% =");

        c.press(AC);
        type(c, "200");
        c.press(SUB);
        type(c, "10");
        c.press(PCT);
        assertValue(c, "180");
        assertExpr(c, "200 \u2212 10%");
        c.press(EQ);
        assertValue(c, "180");

        c.press(AC);
        type(c, "5");
        c.press(ADD);
        type(c, "3");
        c.press(PCT);
        assertValue(c, "5.15");

        c.press(AC);
        type(c, "0");
        c.press(ADD);
        type(c, "10");
        c.press(PCT);
        assertValue(c, "0");
    }

    @Test
    public void percentMultiplyAndDivideConvertRightOperand() {
        WidgetCalc c = new WidgetCalc();
        type(c, "200");
        c.press(MUL);
        type(c, "10");
        c.press(PCT);
        assertValue(c, "20");
        assertExpr(c, "200 \u00D7 10%");
        c.press(EQ);
        assertValue(c, "20");

        c.press(AC);
        type(c, "200");
        c.press(DIV);
        type(c, "10");
        c.press(PCT);
        assertValue(c, "2000");
        assertExpr(c, "200 \u00F7 10%");

        c.press(AC);
        type(c, "50");
        c.press(MUL);
        type(c, "50");
        c.press(PCT);
        assertValue(c, "25");
    }

    @Test
    public void percentWhileWaitingForOperandIsIgnored() {
        WidgetCalc c = new WidgetCalc();
        type(c, "200");
        c.press(ADD);
        c.press(PCT);
        assertValue(c, "200");
        assertExpr(c, "200 +");
        type(c, "10");
        c.press(EQ);
        assertValue(c, "210");
    }

    @Test
    public void percentAfterCompletedPercentStartsNewCalculation() {
        WidgetCalc c = new WidgetCalc();
        type(c, "200");
        c.press(ADD);
        type(c, "10");
        c.press(PCT);
        assertValue(c, "220");
        c.press(ADD);
        type(c, "5");
        c.press(EQ);
        assertValue(c, "225");
    }

    @Test
    public void percentWithTrailingDecimalAndDivisionByZero() {
        WidgetCalc c = new WidgetCalc();
        type(c, "200");
        c.press(ADD);
        type(c, "10.");
        c.press(PCT);
        assertValue(c, "220");
        assertExpr(c, "200 + 10%");

        c.press(AC);
        type(c, "10");
        c.press(DIV);
        type(c, "0");
        c.press(PCT);
        assertValue(c, "Error");
        assertTrue(c.isError());
    }

    /* ---------------- equals repetition ---------------- */

    @Test
    public void repeatedEquals_repeatsLastOperation() {
        WidgetCalc c = new WidgetCalc();
        type(c, "2");
        c.press(ADD);
        type(c, "3");
        c.press(EQ);
        assertValue(c, "5");
        c.press(EQ);
        assertValue(c, "8");
        assertExpr(c, "5 + 3 =");
        c.press(EQ);
        assertValue(c, "11");
        assertExpr(c, "8 + 3 =");

        c.press(AC);
        type(c, "10");
        c.press(SUB);
        type(c, "2");
        c.press(EQ);
        assertValue(c, "8");
        c.press(EQ);
        assertValue(c, "6");

        c.press(AC);
        type(c, "2");
        c.press(MUL);
        type(c, "3");
        c.press(EQ);
        assertValue(c, "6");
        c.press(EQ);
        assertValue(c, "18");

        c.press(AC);
        type(c, "8");
        c.press(DIV);
        type(c, "2");
        c.press(EQ);
        assertValue(c, "4");
        c.press(EQ);
        assertValue(c, "2");
    }

    @Test
    public void equalsOnPlainEntryDoesNotRepeat() {
        WidgetCalc c = new WidgetCalc();
        type(c, "5");
        c.press(EQ);
        c.press(EQ);
        assertValue(c, "5");
    }

    /* ---------------- divide by zero ---------------- */

    @Test
    public void divideByZero_showsErrorAndRecoversOnNextDigit() {
        WidgetCalc c = new WidgetCalc();
        type(c, "10");
        c.press(DIV);
        type(c, "0");
        c.press(EQ);
        assertValue(c, "Error");
        assertExpr(c, "10 \u00F7 0 =");
        assertTrue(c.isError());
        assertFalse(c.isTyping());

        // Next key (a digit) recovers into a clean, working calculator.
        c.press("7");
        assertFalse(c.isError());
        assertValue(c, "7");
        assertExpr(c, "");
        c.press(ADD);
        type(c, "1");
        c.press(EQ);
        assertValue(c, "8");
        assertExpr(c, "7 + 1 =");
    }

    @Test
    public void divideByZero_recoversCleanlyFromEveryKeyKind() {
        WidgetCalc c = new WidgetCalc();
        type(c, "1");
        c.press(DIV);
        type(c, "0");
        c.press(EQ);
        assertValue(c, "Error");
        c.press(AC);
        assertFalse(c.isError());
        assertValue(c, "0");
        assertExpr(c, "");

        WidgetCalc opAfterError = calc("1", DIV, "0", EQ);
        opAfterError.press(ADD);
        assertFalse(opAfterError.isError());
        assertValue(opAfterError, "0");
        assertExpr(opAfterError, "");

        WidgetCalc equalsAfterError = calc("1", DIV, "0", EQ);
        equalsAfterError.press(EQ);
        assertFalse(equalsAfterError.isError());
        assertValue(equalsAfterError, "0");

        WidgetCalc dotAfterError = calc("1", DIV, "0", EQ);
        dotAfterError.press(DOT);
        assertFalse(dotAfterError.isError());
        assertValue(dotAfterError, "0.");
        dotAfterError.press("5");
        assertValue(dotAfterError, "0.5");

        WidgetCalc backAfterError = calc("1", DIV, "0", EQ);
        backAfterError.press(BACK);
        assertFalse(backAfterError.isError());
        assertValue(backAfterError, "0");
    }

    @Test
    public void divideByZeroInsideChainedOperatorShowsError() {
        WidgetCalc c = new WidgetCalc();
        type(c, "5");
        c.press(ADD);
        type(c, "6");
        c.press(DIV);
        assertValue(c, "11");
        type(c, "0");
        c.press(ADD); // resolves 11 ÷ 0 before switching operator
        assertValue(c, "Error");
        assertExpr(c, "11 \u00F7 0 =");
        type(c, "2");
        assertValue(c, "2");
    }

    /* ---------------- 20+ chained operations ---------------- */

    @Test
    public void twentyFiveChainedAdditions() {
        WidgetCalc c = new WidgetCalc();
        for (int i = 1; i <= 25; i++) {
            type(c, String.valueOf(i));
            c.press(i < 25 ? ADD : EQ);
        }
        assertValue(c, "325");
        assertExpr(c, "300 + 25 =");
        assertFalse(c.isError());
    }

    @Test
    public void twentyFiveMixedChainedOperations() {
        // 25 operators before "=", mixing × ÷ + −: all intermediate values are exact.
        String[][] steps = {
            {MUL, "3"}, {MUL, "4"}, {MUL, "5"}, {DIV, "6"}, {ADD, "7"},
            {SUB, "8"}, {MUL, "2"}, {ADD, "10"}, {DIV, "4"}, {ADD, "5"},
            {MUL, "3"}, {SUB, "1"}, {DIV, "2"}, {ADD, "25"}, {DIV, "5"},
            {MUL, "10"}, {ADD, "1"}, {SUB, "2"}, {DIV, "9"}, {MUL, "11"},
            {ADD, "4"}, {DIV, "5"}, {MUL, "4"}, {SUB, "50"}, {ADD, "7"}
        };
        String[] afterOperator = {
            "6", "24", "120", "20", "27",
            "19", "38", "48", "12", "17",
            "51", "50", "25", "50", "10",
            "100", "101", "99", "11", "121",
            "125", "25", "100", "50", "57"
        };

        WidgetCalc c = new WidgetCalc();
        type(c, "2");
        for (int i = 0; i < steps.length; i++) {
            c.press(steps[i][0]);
            // Pressing the operator evaluated the previous step; the last pending "+" is
            // applied when "=" is pressed below, so check the 24 intermediate results first.
            if (i > 0) {
                assertValue(c, afterOperator[i - 1]);
            }
            type(c, steps[i][1]);
        }
        c.press(EQ);
        assertValue(c, "57");
        assertExpr(c, "50 + 7 =");
        assertFalse(c.isError());

        // Keep chaining with repeated equals: 57 + 7 = 64 = 71.
        c.press(EQ);
        assertValue(c, "64");
        c.press(EQ);
        assertValue(c, "71");
    }

    /* ---------------- formatting ---------------- */

    @Test
    public void formatting_stripsTrailingZeros() {
        WidgetCalc c = new WidgetCalc();
        enter(c, "1.50");
        c.press(ADD);
        enter(c, "2.50");
        c.press(EQ);
        assertValue(c, "4");

        c.press(AC);
        enter(c, "2.50");
        c.press(MUL);
        enter(c, "2");
        c.press(EQ);
        assertValue(c, "5");

        c.press(AC);
        type(c, "10");
        c.press(DIV);
        type(c, "4");
        c.press(EQ);
        assertValue(c, "2.5");

        c.press(AC);
        enter(c, "0.50");
        c.press(ADD);
        enter(c, "0.50");
        c.press(EQ);
        assertValue(c, "1");
    }

    @Test
    public void formatting_twelveDigitResultsStayPlain() {
        WidgetCalc c = new WidgetCalc();
        type(c, "123456789012");
        assertValue(c, "123456789012");
        c.press(EQ);
        assertValue(c, "123456789012");

        c.press(AC);
        type(c, "999999999999");
        c.press(EQ);
        assertValue(c, "999999999999");
    }

    @Test
    public void formatting_largeResultsUseScientificNotation() {
        WidgetCalc c = new WidgetCalc();
        type(c, "999999999999");
        c.press(ADD);
        type(c, "1");
        c.press(EQ);
        assertValue(c, "1E+12");

        c.press(AC);
        type(c, "1000000");
        c.press(MUL);
        type(c, "1000000");
        c.press(EQ);
        assertValue(c, "1E+12");

        c.press(AC);
        type(c, "123456789012");
        c.press(MUL);
        type(c, "10");
        c.press(EQ);
        assertValue(c, "1.23456789012E+12");

        assertEquals("9.99999999998E+23", WidgetCalc.format(new BigDecimal("999999999998000000000001")));
        assertEquals("1.5E+15", WidgetCalc.format(new BigDecimal("1500000000000000")));
    }

    @Test
    public void formatting_smallResultsUseScientificNotation() {
        WidgetCalc c = new WidgetCalc();
        type(c, "1");
        c.press(DIV);
        type(c, "100000000");
        c.press(EQ);
        assertValue(c, "0.00000001");

        c.press(AC);
        type(c, "1");
        c.press(DIV);
        type(c, "1000000000");
        c.press(EQ);
        assertValue(c, "0.000000001");

        c.press(AC);
        type(c, "1");
        c.press(DIV);
        type(c, "10000000000");
        c.press(EQ);
        assertValue(c, "1E-10");

        c.press(AC);
        type(c, "1");
        c.press(DIV);
        type(c, "100000000000");
        c.press(EQ);
        assertValue(c, "1E-11");

        c.press(DIV);
        type(c, "1000");
        c.press(EQ);
        assertValue(c, "1E-14");

        c.press(AC);
        type(c, "1");
        c.press(DIV);
        type(c, "8");
        c.press(EQ);
        assertValue(c, "0.125");
    }

    @Test
    public void format_handlesZeroAndNull() {
        assertEquals("0", WidgetCalc.format(null));
        assertEquals("0", WidgetCalc.format(BigDecimal.ZERO));
        assertEquals("0", WidgetCalc.format(new BigDecimal("-0.000")));
        assertEquals("-12.5", WidgetCalc.format(new BigDecimal("-12.500")));
    }

    @Test
    public void precision_isTwelveSignificantDigitsHalfUp() {
        WidgetCalc c = new WidgetCalc();
        type(c, "1");
        c.press(DIV);
        type(c, "3");
        c.press(EQ);
        assertValue(c, "0.333333333333");

        c.press(AC);
        type(c, "2");
        c.press(DIV);
        type(c, "3");
        c.press(EQ);
        assertValue(c, "0.666666666667"); // last digit rounded HALF_UP

        c.press(MUL);
        type(c, "3");
        c.press(EQ);
        assertValue(c, "2"); // 0.666666666667 × 3 = 2.000000000001 → rounded to 12 digits = 2

        c.press(AC);
        type(c, "1");
        c.press(DIV);
        type(c, "3");
        c.press(EQ);
        c.press(MUL);
        type(c, "3");
        c.press(EQ);
        assertValue(c, "0.999999999999");
    }

    /* ---------------- expression line ---------------- */

    @Test
    public void expressionLine_tracksPendingCalculation() {
        WidgetCalc c = new WidgetCalc();
        assertExpr(c, "");
        type(c, "200");
        assertExpr(c, "");
        c.press(ADD);
        assertExpr(c, "200 +");
        type(c, "10");
        assertExpr(c, "200 + 10");
        c.press(PCT);
        assertExpr(c, "200 + 10%");
        c.press(EQ);
        assertExpr(c, "200 + 10% =");

        c.press(AC);
        type(c, "2");
        c.press(ADD);
        type(c, "3");
        c.press(EQ);
        assertExpr(c, "2 + 3 =");
        c.press(EQ);
        assertExpr(c, "5 + 3 =");
        c.press(EQ);
        assertExpr(c, "8 + 3 =");
    }

    @Test
    public void expressionLine_emptyWhenStartingFreshAfterOperator() {
        WidgetCalc c = new WidgetCalc();
        type(c, "200");
        c.press(ADD);
        type(c, "10");
        c.press(PCT);
        c.press(AC);
        assertExpr(c, "");
        type(c, "9");
        assertExpr(c, "");
    }

    /* ---------------- snapshot / restore ---------------- */

    private static WidgetCalc snapshotCopy(WidgetCalc src) {
        return WidgetCalc.fromSnapshot(
                src.displayText(),
                src.getAccumulatorText(),
                src.getPendingOperatorText(),
                src.isTyping(),
                src.isError(),
                src.getRepeatOperatorText(),
                src.getRepeatOperandText(),
                src.getExpressionPrefix());
    }

    @Test
    public void snapshotRoundTrip_midCalculation() {
        WidgetCalc a = new WidgetCalc();
        type(a, "12");
        a.press(ADD);
        type(a, "34");
        a.press(MUL);
        assertValue(a, "46");
        assertExpr(a, "46 \u00D7");

        WidgetCalc b = snapshotCopy(a);
        assertValue(b, "46");
        assertExpr(b, "46 \u00D7");
        assertFalse(b.isTyping());

        a.press("2");
        a.press(EQ);
        b.press("2");
        b.press(EQ);
        assertValue(a, "92");
        assertValue(b, "92");
        assertExpr(b, "46 \u00D7 2 =");
    }

    @Test
    public void snapshotRoundTrip_whileTyping() {
        WidgetCalc a = new WidgetCalc();
        type(a, "200");
        a.press(ADD);
        type(a, "10");
        assertExpr(a, "200 + 10");

        WidgetCalc b = snapshotCopy(a);
        assertExpr(b, "200 + 10");
        b.press(PCT);
        b.press(EQ);
        assertValue(b, "220");
        assertExpr(b, "200 + 10% =");

        a.press(PCT);
        a.press(EQ);
        assertValue(a, "220");
    }

    @Test
    public void snapshotRoundTrip_preservesRepeatEquals() {
        WidgetCalc a = calc("2", ADD, "3", EQ);
        assertValue(a, "5");

        WidgetCalc b = snapshotCopy(a);
        b.press(EQ);
        assertValue(b, "8");
        b.press(EQ);
        assertValue(b, "11");

        a.press(EQ);
        a.press(EQ);
        assertValue(a, "11");
    }

    @Test
    public void snapshotRoundTrip_preservesErrorState() {
        WidgetCalc a = calc("9", DIV, "0", EQ);
        assertValue(a, "Error");
        assertTrue(a.isError());

        WidgetCalc b = snapshotCopy(a);
        assertValue(b, "Error");
        assertTrue(b.isError());
        assertExpr(b, "9 \u00F7 0 =");
        b.press("4");
        assertValue(b, "4");
        assertFalse(b.isError());
    }

    @Test
    public void snapshotRoundTrip_keepsNegativeEntryAndDecimals() {
        WidgetCalc a = new WidgetCalc();
        type(a, "1.5");
        a.press(SIGN);
        a.press(ADD);
        type(a, "2.25");

        WidgetCalc b = snapshotCopy(a);
        assertValue(b, "2.25");
        assertExpr(b, "-1.5 + 2.25");
        b.press(EQ);
        assertValue(b, "0.75");
        assertExpr(b, "-1.5 + 2.25 =");

        // The negated entry itself also survives a snapshot taken before the operator.
        WidgetCalc typed = new WidgetCalc();
        type(typed, "1.5");
        typed.press(SIGN);
        WidgetCalc restoredTyped = snapshotCopy(typed);
        assertValue(restoredTyped, "-1.5");
        assertTrue(restoredTyped.isTyping());
        restoredTyped.press(ADD);
        type(restoredTyped, "2.25");
        restoredTyped.press(EQ);
        assertValue(restoredTyped, "0.75");

        // A trailing decimal point while typing is preserved too.
        WidgetCalc trailing = new WidgetCalc();
        type(trailing, "12.");
        WidgetCalc restoredTrailing = snapshotCopy(trailing);
        assertValue(restoredTrailing, "12.");
        assertTrue(restoredTrailing.isTyping());
        restoredTrailing.press("5");
        restoredTrailing.press(EQ);
        assertValue(restoredTrailing, "12.5");
    }

    @Test
    public void fromSnapshot_corruptOrMissingDataFallsBackToFreshCalculator() {
        WidgetCalc fromNull = WidgetCalc.fromSnapshot(null, null, "", false, false, "", null, "");
        assertValue(fromNull, "0");
        assertExpr(fromNull, "");

        WidgetCalc fromGarbage = WidgetCalc.fromSnapshot(
                "not-a-number", "abc", "?", false, false, "!", "also-bad", null);
        assertValue(fromGarbage, "0");
        assertFalse(fromGarbage.isError());
        assertEquals("", fromGarbage.getPendingOperatorText());
        assertEquals("", fromGarbage.getExpressionPrefix());

        // A stale accumulator without a pending operator is dropped.
        WidgetCalc orphanAcc = WidgetCalc.fromSnapshot("5", "123", "", true, false, "", null, "");
        assertValue(orphanAcc, "5");
        assertEquals("", orphanAcc.getPendingOperatorText());
        assertEquals(null, orphanAcc.getAccumulatorText());
        orphanAcc.press(ADD);
        type(orphanAcc, "3");
        orphanAcc.press(EQ);
        assertValue(orphanAcc, "8");
    }

    @Test
    public void snapshotRoundTrip_afterClear() {
        WidgetCalc a = calc("5", ADD, "5", EQ, AC);
        WidgetCalc b = snapshotCopy(a);
        assertValue(b, "0");
        assertExpr(b, "");
        assertFalse(b.isTyping());
        assertFalse(b.isError());
    }
}
