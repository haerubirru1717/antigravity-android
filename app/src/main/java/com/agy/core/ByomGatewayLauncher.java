package com.agy.core;

import android.util.Log;

import com.agy.runtime.ByomEndpoints;
import com.agy.runtime.RuntimeManager;
import com.agy.util.ProcessUtils;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Manages the optional bundled agy-byom local gateway process on 127.0.0.1:24180.
 * Default OFF unless filesDir/byom/enabled exists. Fail-closed on any startup error.
 */
public final class ByomGatewayLauncher {

    private static final String TAG = "ByomGatewayLauncher";
    public static final String BINARY_NAME = "agy-byom-linux-arm64";
    public static final int GATEWAY_PORT = 24180;
    private static final long READY_TIMEOUT_MS = 5000L;

    private ByomGatewayLauncher() {
    }

    public static File getByomDir(File filesDir) {
        return new File(filesDir, "byom");
    }

    public static boolean isEnabled(File filesDir) {
        return new File(getByomDir(filesDir), "enabled").isFile();
    }

    public static ByomEndpoints verifiedEndpoints() {
        return ByomEndpoints.localGateway(GATEWAY_PORT);
    }

    public static Process startAndAwaitReady(RuntimeManager runtime, File filesDir) throws IOException {
        File bin = new File(runtime.getBinDir(), BINARY_NAME);
        if (!bin.isFile()) {
            throw new IOException("BYOM enabled, but gateway binary missing: " + bin.getAbsolutePath());
        }

        File byomDir = getByomDir(filesDir);
        if (!byomDir.isDirectory() && !byomDir.mkdirs()) {
            throw new IOException("Failed to create BYOM config dir: " + byomDir.getAbsolutePath());
        }
        File configFile = ensureLoopbackConfig(byomDir);

        ProcessBuilder pb = new ProcessBuilder(
                bin.getAbsolutePath(),
                "serve",
                "--config", configFile.getAbsolutePath(),
                "--port", String.valueOf(GATEWAY_PORT)
        );
        // CWD and HOME = filesDir so agy-byom reads etc/resolv.conf and shares ~/.gemini,
        // ~/.codex, and ~/.kiro with language_server, while --config stays in filesDir/byom/config.json.
        pb.directory(filesDir);
        pb.redirectErrorStream(true);
        CoreEnvironment.applyForByomGateway(runtime, pb, filesDir);

        final Process proc = pb.start();
        final String expectedBanner = "listening on http://127.0.0.1:" + GATEWAY_PORT;
        final CountDownLatch bannerSeen = new CountDownLatch(1);
        final AtomicBoolean readyFlag = new AtomicBoolean(false);
        final StringBuilder recentLog = new StringBuilder();

        Thread drainer = new Thread(() -> {
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(proc.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    Log.d(TAG, line);
                    synchronized (recentLog) {
                        if (recentLog.length() > 1500) {
                            recentLog.delete(0, recentLog.length() - 1000);
                        }
                        recentLog.append(line).append('\n');
                    }
                    if (!readyFlag.get() && line.contains(expectedBanner)) {
                        readyFlag.set(true);
                        bannerSeen.countDown();
                    }
                }
            } catch (IOException ignored) {
            } finally {
                bannerSeen.countDown();
            }
        }, "ByomGatewayLogThread");
        drainer.setDaemon(true);
        drainer.start();

        boolean waited;
        try {
            waited = bannerSeen.await(READY_TIMEOUT_MS, TimeUnit.MILLISECONDS);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            LaunchedProcesses.stopQuietly(proc);
            throw new IOException("Interrupted waiting for BYOM gateway readiness", ie);
        }

        if (!waited || !readyFlag.get() || !ProcessUtils.isAlive(proc)) {
            int code = ProcessUtils.isAlive(proc) ? -1 : ProcessUtils.exitCode(proc);
            LaunchedProcesses.stopQuietly(proc);
            String tail;
            synchronized (recentLog) {
                tail = recentLog.toString().trim();
            }
            throw new IOException("BYOM gateway failed to bind 127.0.0.1:" + GATEWAY_PORT
                    + (code >= 0 ? " (exit " + code + ")" : " (timeout)")
                    + (tail.isEmpty() ? "" : "\n" + tail));
        }

        if (!probeHealthz(GATEWAY_PORT) || !ProcessUtils.isAlive(proc)) {
            LaunchedProcesses.stopQuietly(proc);
            throw new IOException("BYOM gateway bound port but /healthz check failed on 127.0.0.1:" + GATEWAY_PORT);
        }

        Log.i(TAG, "BYOM gateway ready on http://127.0.0.1:" + GATEWAY_PORT);
        return proc;
    }

    private static File ensureLoopbackConfig(File byomDir) throws IOException {
        File cfg = new File(byomDir, "config.json");
        if (!cfg.isFile()) {
            String initial = "{\n  \"server\": {\n    \"host\": \"127.0.0.1\",\n    \"port\": "
                    + GATEWAY_PORT + "\n  }\n}\n";
            try (FileOutputStream fos = new FileOutputStream(cfg)) {
                fos.write(initial.getBytes(StandardCharsets.UTF_8));
            }
            return cfg;
        }
        byte[] raw = readAllBytes(cfg);
        String content = new String(raw, StandardCharsets.UTF_8);
        if (!content.contains("\"127.0.0.1\"")) {
            throw new IOException("BYOM config.json must bind server.host to 127.0.0.1: " + cfg.getAbsolutePath());
        }
        return cfg;
    }

    private static byte[] readAllBytes(File file) throws IOException {
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] buf = new byte[(int) Math.min(file.length(), 1024 * 1024)];
            int offset = 0;
            int n;
            while (offset < buf.length && (n = fis.read(buf, offset, buf.length - offset)) != -1) {
                offset += n;
            }
            byte[] out = new byte[offset];
            System.arraycopy(buf, 0, out, 0, offset);
            return out;
        }
    }

    private static boolean probeHealthz(int port) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("http://127.0.0.1:" + port + "/healthz");
            conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(1000);
            conn.setReadTimeout(1000);
            conn.setRequestMethod("GET");
            int code = conn.getResponseCode();
            return code >= 200 && code < 300;
        } catch (IOException e) {
            return false;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }
}
