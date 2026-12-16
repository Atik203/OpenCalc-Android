package app.opencalc.calculator;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;

/**
 * Pure-Java calculator engine that backs the OpenCalc home-screen widget.
 *
 * <p>No Android imports: state persistence (SharedPreferences) lives in
 * {@link OpenCalcWidgetProvider} so this class is unit-testable on the JVM.
 *
 * <p>Semantics (standard immediate-execution pocket calculator):
 * <ul>
 *   <li>Chained {@code + − × ÷} evaluate left-to-right as each operator is pressed.</li>
 *   <li>Percent follows calculator semantics: {@code 200 + 10 %} adds 10% of 200 (= 220),
 *       {@code 200 − 10 %} subtracts 10% of 200 (= 180), {@code 200 × 10 %} and
 *       {@code 200 ÷ 10 %} convert the right operand to 0.1, and a standalone
 *       {@code 50 %} is 0.5.</li>
 *   <li>{@code =} repeats the last operation on subsequent presses
 *       ({@code 2 + 3 = =} → 5, 8).</li>
 *   <li>Division by zero displays {@code "Error"}; the next key recovers cleanly
 *       (digits / decimal start a fresh number, everything else resets to 0).</li>
 *   <li>Arithmetic uses {@link BigDecimal} with 12 significant digits, rounded
 *       HALF_UP. Results strip trailing zeros, never show floating-point artifacts,
 *       and switch to {@code E+nn}/{@code E-nn} notation outside 1e-9 .. 1e12.</li>
 * </ul>
 *
 * <p>All methods are safe to call with arbitrary input; unknown keys are ignored and
 * no method throws on normal calculator input.
 */
public final class WidgetCalc {

    // Key tokens used in widget intents / tests.
    public static final String KEY_CLEAR = "AC";
    public static final String KEY_BACKSPACE = "BACK";
    public static final String KEY_PERCENT = "PCT";
    public static final String KEY_DIVIDE = "DIV";
    public static final String KEY_MULTIPLY = "MUL";
    public static final String KEY_SUBTRACT = "SUB";
    public static final String KEY_ADD = "ADD";
    public static final String KEY_SIGN = "SIGN";
    public static final String KEY_DECIMAL = "DOT";
    public static final String KEY_EQUALS = "EQ";

    public static final String ERROR_TEXT = "Error";
    public static final int SIGNIFICANT_DIGITS = 12;

    private static final MathContext MC = new MathContext(SIGNIFICANT_DIGITS, RoundingMode.HALF_UP);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final int MAX_INPUT_SIGNIFICANT_DIGITS = 12;
    private static final int MAX_INPUT_LENGTH = 32;

    private static final char OP_NONE = 0;
    private static final char OP_ADD = '+';
    private static final char OP_SUB = '-';
    private static final char OP_MUL = '*';
    private static final char OP_DIV = '/';

    private String display;
    private BigDecimal acc;
    private char pendingOp;
    private boolean typing;
    private boolean error;
    private char repeatOp;
    private BigDecimal repeatOperand;
    private String exprPrefix;

    public WidgetCalc() {
        reset();
    }

    private void reset() {
        display = "0";
        acc = null;
        pendingOp = OP_NONE;
        typing = false;
        error = false;
        repeatOp = OP_NONE;
        repeatOperand = null;
        exprPrefix = "";
    }

    /** Clears everything (same as pressing AC). */
    public void clear() {
        reset();
    }

    /** Main display line: the current entry or formatted result. */
    public String displayText() {
        return display;
    }

    /**
     * Secondary display line: the expression prefix plus the number currently being
     * typed (e.g. {@code "200 + 10"} while typing, {@code "200 + 10% ="} after equals).
     */
    public String expressionText() {
        if (typing && !exprPrefix.isEmpty()) return exprPrefix + display;
        return exprPrefix.trim();
    }

    /** Applies a key press. Unknown or null keys are ignored. */
    public void press(String key) {
        if (key == null || key.isEmpty()) return;

        if (error) {
            if (KEY_CLEAR.equals(key)) {
                reset();
                return;
            }
            // Recover cleanly on the next key: fresh calculator; only a digit or a decimal
            // point starts a new number immediately.
            reset();
            if (isDigitKey(key)) {
                digit(key.charAt(0));
            } else if (KEY_DECIMAL.equals(key)) {
                decimal();
            }
            return;
        }

        if (KEY_CLEAR.equals(key)) {
            reset();
        } else if (KEY_BACKSPACE.equals(key)) {
            backspace();
        } else if (KEY_PERCENT.equals(key)) {
            percent();
        } else if (KEY_DIVIDE.equals(key)) {
            operator(OP_DIV);
        } else if (KEY_MULTIPLY.equals(key)) {
            operator(OP_MUL);
        } else if (KEY_SUBTRACT.equals(key)) {
            operator(OP_SUB);
        } else if (KEY_ADD.equals(key)) {
            operator(OP_ADD);
        } else if (KEY_SIGN.equals(key)) {
            toggleSign();
        } else if (KEY_DECIMAL.equals(key)) {
            decimal();
        } else if (KEY_EQUALS.equals(key)) {
            equals();
        } else if (isDigitKey(key)) {
            digit(key.charAt(0));
        }
    }

    /* ================================================================== *
     * Input handling
     * ================================================================== */

    private static boolean isDigitKey(String key) {
        return key.length() == 1 && key.charAt(0) >= '0' && key.charAt(0) <= '9';
    }

    /** True when a new entry is about to replace a finished calculation. */
    private void beginFreshEntryIfIdle() {
        if (pendingOp == OP_NONE) {
            acc = null;
            repeatOp = OP_NONE;
            repeatOperand = null;
            exprPrefix = "";
        }
    }

    private void digit(char d) {
        if (!typing) {
            beginFreshEntryIfIdle();
            display = String.valueOf(d);
            typing = true;
            return;
        }
        if (display.equals("0")) {
            display = String.valueOf(d);
            return;
        }
        if (display.equals("-0")) {
            display = "-" + d;
            return;
        }
        if (!canAppendDigit()) return;
        display = display + d;
    }

    private void decimal() {
        if (!typing) {
            beginFreshEntryIfIdle();
            display = "0.";
            typing = true;
            return;
        }
        if (display.indexOf('.') >= 0) return;
        if (display.length() >= MAX_INPUT_LENGTH) return;
        display = display + ".";
    }

    private boolean canAppendDigit() {
        if (display.length() >= MAX_INPUT_LENGTH) return false;
        return significantDigits(display) < MAX_INPUT_SIGNIFICANT_DIGITS;
    }

    /** Counts digits after leading zeros are skipped ("0.0012" → 2, "12.50" → 4). */
    private static int significantDigits(String s) {
        int count = 0;
        boolean started = false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c < '0' || c > '9') continue;
            if (!started && c == '0') continue;
            started = true;
            count++;
        }
        return count;
    }

    private void backspace() {
        if (!typing) return;
        if (display.length() <= 1) {
            display = "0";
            return;
        }
        String next = display.substring(0, display.length() - 1);
        if (next.isEmpty() || next.equals("-") || next.equals("-0")) {
            display = "0";
        } else {
            display = next;
        }
    }

    private void toggleSign() {
        if (!typing) {
            // Waiting for the right operand after an operator: nothing safe to negate yet.
            if (pendingOp != OP_NONE) return;
            BigDecimal value = parseDisplay();
            if (value == null) return;
            display = format(value.negate());
            return;
        }
        if (display.equals("0")) return;
        if (display.startsWith("-")) {
            display = display.substring(1);
        } else {
            display = "-" + display;
        }
    }

    /* ================================================================== *
     * Operations
     * ================================================================== */

    private void operator(char op) {
        BigDecimal current = parseDisplay();
        if (current == null) return;

        repeatOp = OP_NONE;
        repeatOperand = null;

        if (pendingOp != OP_NONE) {
            if (typing) {
                BigDecimal left = acc == null ? BigDecimal.ZERO : acc;
                BigDecimal result = apply(left, pendingOp, current);
                if (result == null) {
                    enterError(format(left) + " " + symbol(pendingOp) + " " + format(current) + " =");
                    return;
                }
                acc = result;
                display = format(result);
                typing = false;
            }
            // If no number was typed since the last operator, just swap the pending operator.
            pendingOp = op;
            exprPrefix = format(acc) + " " + symbol(op) + " ";
        } else {
            acc = current;
            pendingOp = op;
            typing = false;
            display = format(acc);
            exprPrefix = display + " " + symbol(op) + " ";
        }
    }

    private void percent() {
        if (pendingOp == OP_NONE) {
            BigDecimal current = parseDisplay();
            if (current == null) return;
            String currentText = typing ? stripTrailingDot(display) : format(current);
            BigDecimal converted = current.movePointLeft(2).round(MC);
            display = format(converted);
            typing = false;
            acc = null;
            repeatOp = OP_NONE;
            repeatOperand = null;
            exprPrefix = currentText + "%";
            return;
        }
        // Waiting for the right operand: "%" is ignored until a number is entered.
        if (!typing) return;
        BigDecimal operand = parseDisplay();
        if (operand == null) return;
        BigDecimal left = acc == null ? BigDecimal.ZERO : acc;
        String operandText = stripTrailingDot(display);
        String expr = format(left) + " " + symbol(pendingOp) + " " + operandText + "%";

        BigDecimal converted;
        switch (pendingOp) {
            case OP_ADD:
            case OP_SUB:
                // Calculator percent: the right operand is a percentage of the left operand.
                converted = left.multiply(operand).divide(HUNDRED, MC);
                break;
            case OP_MUL:
            case OP_DIV:
            default:
                converted = operand.movePointLeft(2);
                break;
        }

        BigDecimal result = apply(left, pendingOp, converted);
        if (result == null) {
            enterError(expr + " =");
            return;
        }
        acc = null;
        pendingOp = OP_NONE;
        repeatOp = OP_NONE;
        repeatOperand = null;
        typing = false;
        display = format(result);
        exprPrefix = expr;
    }

    private void equals() {
        if (pendingOp != OP_NONE) {
            BigDecimal current = parseDisplay();
            if (current == null) return;
            BigDecimal left = acc == null ? BigDecimal.ZERO : acc;
            BigDecimal result = apply(left, pendingOp, current);
            String expr = format(left) + " " + symbol(pendingOp) + " " + format(current) + " =";
            if (result == null) {
                enterError(expr);
                return;
            }
            repeatOp = pendingOp;
            repeatOperand = current;
            pendingOp = OP_NONE;
            acc = null;
            typing = false;
            display = format(result);
            exprPrefix = expr;
            return;
        }
        if (repeatOp != OP_NONE && repeatOperand != null) {
            BigDecimal left = parseDisplay();
            if (left == null) return;
            BigDecimal result = apply(left, repeatOp, repeatOperand);
            String expr = format(left) + " " + symbol(repeatOp) + " " + format(repeatOperand) + " =";
            if (result == null) {
                enterError(expr);
                return;
            }
            typing = false;
            display = format(result);
            exprPrefix = expr;
            return;
        }
        // Nothing pending: commit the typed number (or leave the previous result alone).
        if (!typing && !exprPrefix.isEmpty()) {
            if (!exprPrefix.endsWith("=")) exprPrefix = exprPrefix + " =";
            return;
        }
        BigDecimal current = parseDisplay();
        if (current == null) return;
        display = format(current);
        typing = false;
        if (exprPrefix.isEmpty()) {
            exprPrefix = display + " =";
        } else if (!exprPrefix.endsWith("=")) {
            exprPrefix = exprPrefix + " =";
        }
    }

    private void enterError(String expr) {
        display = ERROR_TEXT;
        acc = null;
        pendingOp = OP_NONE;
        typing = false;
        error = true;
        repeatOp = OP_NONE;
        repeatOperand = null;
        exprPrefix = expr == null ? "" : expr;
    }

    /* ================================================================== *
     * Helpers
     * ================================================================== */

    private BigDecimal parseDisplay() {
        try {
            String s = display;
            if (s.endsWith(".")) s = s + "0";
            return new BigDecimal(s);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Applies one binary operation with 12-digit precision; null means division by zero. */
    private static BigDecimal apply(BigDecimal left, char op, BigDecimal right) {
        if (left == null || right == null) return null;
        switch (op) {
            case OP_ADD:
                return left.add(right, MC);
            case OP_SUB:
                return left.subtract(right, MC);
            case OP_MUL:
                return left.multiply(right, MC);
            case OP_DIV:
                if (right.signum() == 0) return null;
                return left.divide(right, MC);
            default:
                return null;
        }
    }

    private static String stripTrailingDot(String s) {
        if (s != null && s.endsWith(".")) return s.substring(0, s.length() - 1);
        return s == null ? "" : s;
    }

    private static String symbol(char op) {
        switch (op) {
            case OP_ADD:
                return "+";
            case OP_SUB:
                return "\u2212"; // −
            case OP_MUL:
                return "\u00D7"; // ×
            case OP_DIV:
                return "\u00F7"; // ÷
            default:
                return "";
        }
    }

    /**
     * Formats a value with 12 significant digits (HALF_UP), stripping trailing zeros.
     * Plain decimal notation is used for exponents -9 .. 11; scientific notation
     * ({@code 1.5E+12}, {@code 2E-10}) outside that range.
     */
    public static String format(BigDecimal value) {
        if (value == null) return "0";
        BigDecimal rounded = value.round(MC);
        if (rounded.signum() == 0) return "0";
        int exponent = rounded.precision() - rounded.scale() - 1;
        if (exponent >= SIGNIFICANT_DIGITS || exponent <= -10) {
            BigDecimal mantissa = rounded.movePointLeft(exponent).stripTrailingZeros();
            int absExp = Math.abs(exponent);
            return mantissa.toPlainString() + "E" + (exponent < 0 ? "-" : "+") + absExp;
        }
        return rounded.stripTrailingZeros().toPlainString();
    }

    /* ================================================================== *
     * Persistence snapshot (serialization itself lives in the provider)
     * ================================================================== */

    public String getAccumulatorText() {
        return acc == null ? null : acc.toString();
    }

    public String getPendingOperatorText() {
        return pendingOp == OP_NONE ? "" : String.valueOf(pendingOp);
    }

    public String getRepeatOperatorText() {
        return repeatOp == OP_NONE ? "" : String.valueOf(repeatOp);
    }

    public String getRepeatOperandText() {
        return repeatOperand == null ? null : repeatOperand.toString();
    }

    public boolean isTyping() {
        return typing;
    }

    public boolean isError() {
        return error;
    }

    public String getExpressionPrefix() {
        return exprPrefix;
    }

    /**
     * Rebuilds a calculator from persisted fields. Any missing or corrupt snapshot
     * falls back to a fresh calculator instead of throwing.
     */
    public static WidgetCalc fromSnapshot(
            String display,
            String accText,
            String pendingText,
            boolean typing,
            boolean error,
            String repeatText,
            String repeatOperandText,
            String exprPrefix) {
        try {
            WidgetCalc calc = new WidgetCalc();
            String expr = exprPrefix == null ? "" : exprPrefix;
            if (error) {
                calc.enterError(expr);
                return calc;
            }
            if (display == null || display.isEmpty()) return calc;
            calc.display = display;
            if (calc.parseDisplay() == null) return new WidgetCalc();
            calc.typing = typing;
            calc.acc = parseBigDecimal(accText);
            calc.pendingOp = parseOperator(pendingText);
            calc.repeatOp = parseOperator(repeatText);
            calc.repeatOperand = parseBigDecimal(repeatOperandText);
            calc.exprPrefix = expr;

            // Reject inconsistent combinations.
            if (calc.pendingOp == OP_NONE) {
                calc.acc = null;
            } else if (calc.acc == null) {
                calc.pendingOp = OP_NONE;
            }
            if (calc.repeatOp == OP_NONE || calc.repeatOperand == null) {
                calc.repeatOp = OP_NONE;
                calc.repeatOperand = null;
            }
            return calc;
        } catch (Exception e) {
            return new WidgetCalc();
        }
    }

    private static BigDecimal parseBigDecimal(String s) {
        if (s == null || s.isEmpty()) return null;
        try {
            return new BigDecimal(s);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static char parseOperator(String s) {
        if (s == null || s.isEmpty()) return OP_NONE;
        char c = s.charAt(0);
        if (c == OP_ADD || c == OP_SUB || c == OP_MUL || c == OP_DIV) return c;
        return OP_NONE;
    }
}
