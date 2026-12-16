package app.opencalc.calculator;

import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLSurface;
import android.opengl.GLES20;

/**
 * Safe one-shot offscreen EGL/GLES probe for the GPU renderer and vendor strings
 * (v2.6.0). Used only as a soft capability signal by DeviceTier (e.g. to keep
 * old Mali-4xx / Adreno 3xx-5xx GPUs in Lite while midrange/current GPUs land
 * in Balanced/High). Any failure returns empty strings; never throws.
 */
final class GpuProbe {

    private static volatile boolean probed = false;
    private static volatile String renderer = "";
    private static volatile String vendor = "";

    private GpuProbe() {}

    static String[] probe() {
        if (!probed) {
            synchronized (GpuProbe.class) {
                if (!probed) {
                    runProbe();
                    probed = true;
                }
            }
        }
        return new String[] { renderer, vendor };
    }

    private static void runProbe() {
        EGLDisplay display = EGL14.EGL_NO_DISPLAY;
        EGLContext context = EGL14.EGL_NO_CONTEXT;
        EGLSurface surface = EGL14.EGL_NO_SURFACE;
        try {
            display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
            if (display == null || display.equals(EGL14.EGL_NO_DISPLAY)) return;
            int[] version = new int[2];
            if (!EGL14.eglInitialize(display, version, 0, version, 1)) return;

            int[] configAttribs = new int[] {
                EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
                EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT,
                EGL14.EGL_RED_SIZE, 8,
                EGL14.EGL_GREEN_SIZE, 8,
                EGL14.EGL_BLUE_SIZE, 8,
                EGL14.EGL_NONE
            };
            EGLConfig[] configs = new EGLConfig[1];
            int[] numConfigs = new int[1];
            if (!EGL14.eglChooseConfig(
                    display,
                    configAttribs,
                    0,
                    configs,
                    0,
                    configs.length,
                    numConfigs,
                    0
            )) {
                return;
            }
            if (numConfigs[0] <= 0 || configs[0] == null) return;

            int[] contextAttribs = new int[] {
                EGL14.EGL_CONTEXT_CLIENT_VERSION, 2,
                EGL14.EGL_NONE
            };
            context = EGL14.eglCreateContext(
                    display,
                    configs[0],
                    EGL14.EGL_NO_CONTEXT,
                    contextAttribs,
                    0
            );
            if (context == null || context.equals(EGL14.EGL_NO_CONTEXT)) return;

            int[] surfaceAttribs = new int[] { EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE };
            surface = EGL14.eglCreatePbufferSurface(display, configs[0], surfaceAttribs, 0);
            if (surface == null || surface.equals(EGL14.EGL_NO_SURFACE)) return;

            if (!EGL14.eglMakeCurrent(display, surface, surface, context)) return;

            String glRenderer = GLES20.glGetString(GLES20.GL_RENDERER);
            String glVendor = GLES20.glGetString(GLES20.GL_VENDOR);
            renderer = glRenderer == null ? "" : glRenderer;
            vendor = glVendor == null ? "" : glVendor;
        } catch (Throwable ignored) {
            // Any EGL/driver failure falls back to empty strings.
        } finally {
            try {
                if (display != null && !display.equals(EGL14.EGL_NO_DISPLAY)) {
                    EGL14.eglMakeCurrent(
                            display,
                            EGL14.EGL_NO_SURFACE,
                            EGL14.EGL_NO_SURFACE,
                            EGL14.EGL_NO_CONTEXT
                    );
                    if (surface != null && !surface.equals(EGL14.EGL_NO_SURFACE)) {
                        EGL14.eglDestroySurface(display, surface);
                    }
                    if (context != null && !context.equals(EGL14.EGL_NO_CONTEXT)) {
                        EGL14.eglDestroyContext(display, context);
                    }
                    EGL14.eglTerminate(display);
                }
            } catch (Throwable ignored) {}
        }
    }
}
