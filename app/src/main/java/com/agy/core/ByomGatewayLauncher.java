package com.agy.core;

import android.system.Os;
import android.system.OsConstants;
import android.system.StructStat;
import android.util.Log;

import com.agy.runtime.ByomEndpoints;
import com.agy.runtime.RuntimeConfig;
import com.agy.runtime.RuntimeManager;
import com.agy.util.ProcessUtils;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Manages the optional bundled agy-byom local gateway process on 127.0.0.1:24180
 * (or deterministic per-profile loopback port on secondary Android profiles).
 * Default OFF unless filesDir/byom/enabled exists. Fail-closed on any startup error.
 */
public final class ByomGatewayLauncher {

    private static final String TAG = "ByomGatewayLauncher";
    public static final String BINARY_NAME = "agy-byom-linux-arm64";
    public static final int GATEWAY_PORT = 24180;
    private static final int MAX_CA_BUNDLE_BYTES = 8 * 1024 * 1024;
    private static final long READY_TIMEOUT_MS = 5000L;

    private ByomGatewayLauncher() {
    }

    /**
     * Returns 24180 on the primary Android profile (userId 0) so existing Studio
     * bookmarks and config.json remain unchanged, and a deterministic isolated
     * loopback port (24181..25180) on secondary profiles / Dual Apps.
     */
    public static int gatewayPort() {
        int userId = RuntimeConfig.currentUserId();
        if (userId <= 0) {
            return GATEWAY_PORT;
        }
        return GATEWAY_PORT + 1 + (userId % 1000);
    }

    public static File getByomDir(File filesDir) {
        return new File(filesDir, "byom");
    }

    public static boolean isEnabled(File filesDir) {
        return new File(getByomDir(filesDir), "enabled").isFile();
    }

    public static ByomEndpoints verifiedEndpoints() {
        return ByomEndpoints.localGateway(gatewayPort());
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
        int port = gatewayPort();
        File configFile = ensureLoopbackConfig(byomDir, port);
        reapStaleSameUidGateway(filesDir);

        ProcessBuilder pb = new ProcessBuilder(
                bin.getAbsolutePath(),
                "serve",
                "--config", configFile.getAbsolutePath(),
                "--port", String.valueOf(port)
        );
        // CWD and HOME = filesDir so agy-byom reads etc/resolv.conf and shares ~/.gemini,
        // ~/.codex, and ~/.kiro with language_server, while --config stays in filesDir/byom/config.json.
        pb.directory(filesDir);
        pb.redirectErrorStream(true);
        CoreEnvironment.applyForByomGateway(runtime, pb, filesDir);

        final Process proc = pb.start();
        final String expectedBanner = "listening on http://127.0.0.1:" + port;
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
            throw new IOException("BYOM gateway failed to bind 127.0.0.1:" + port
                    + (code >= 0 ? " (exit " + code + ")" : " (timeout)")
                    + (tail.isEmpty() ? "" : "\n" + tail));
        }

        if (!probeHealthz(port) || !ProcessUtils.isAlive(proc)) {
            LaunchedProcesses.stopQuietly(proc);
            throw new IOException("BYOM gateway bound port but /healthz check failed on 127.0.0.1:" + port);
        }

        Log.i(TAG, "BYOM gateway ready on http://127.0.0.1:" + port);
        return proc;
    }

    /**
     * Builds an atomic combined PEM bundle (Android system CAs + agy-byom's local
     * loopback CA {@code byom/certs/ca.crt}) for {@code language_server} so gRPC
     * HTTP/2 Voice Dictation ({@code BidiGenerateContent}) trusts {@code 127.0.0.1}
     * without hitting a false "TLS inspection" error. Validates {@code ca.crt}
     * with {@link CertificateFactory} and fails safe to {@code systemCertFile}.
     */
    public static File ensureMergedCaBundle(File filesDir, File systemCertFile) {
        if (systemCertFile == null || !systemCertFile.isFile() || systemCertFile.length() == 0) {
            return systemCertFile;
        }
        try {
            File certsDir = new File(getByomDir(filesDir), "certs");
            File byomCaFile = new File(certsDir, "ca.crt");
            if (!byomCaFile.isFile() || byomCaFile.length() == 0) {
                Log.w(TAG, "BYOM local ca.crt not found yet; falling back to system CA bundle");
                return systemCertFile;
            }
            byte[] caBytes = readAllBytes(byomCaFile, 256 * 1024);
            if (caBytes.length == 0) {
                return systemCertFile;
            }
            CertificateFactory cf = CertificateFactory.getInstance("X.509");
            Collection<? extends Certificate> parsed =
                    cf.generateCertificates(new ByteArrayInputStream(caBytes));
            if (parsed == null || parsed.isEmpty()) {
                Log.w(TAG, "BYOM ca.crt contained 0 valid X.509 certificates; falling back to system CA bundle");
                return systemCertFile;
            }

            byte[] sysBytes = readAllBytes(systemCertFile, MAX_CA_BUNDLE_BYTES);
            if (sysBytes.length == 0) {
                return systemCertFile;
            }

            ByteArrayOutputStream combinedOut =
                    new ByteArrayOutputStream(sysBytes.length + caBytes.length + 4);
            combinedOut.write(sysBytes);
            if (sysBytes[sysBytes.length - 1] != '\n') {
                combinedOut.write('\n');
            }
            combinedOut.write(caBytes);
            if (caBytes[caBytes.length - 1] != '\n') {
                combinedOut.write('\n');
            }
            byte[] combined = combinedOut.toByteArray();

            File bundleFile = new File(certsDir, "android-ca-bundle.pem");
            if (bundleFile.isFile() && bundleFile.length() == combined.length) {
                byte[] existing = readAllBytes(bundleFile, MAX_CA_BUNDLE_BYTES);
                if (Arrays.equals(existing, combined)) {
                    try {
                        Os.chmod(bundleFile.getAbsolutePath(), 0644);
                    } catch (Throwable ignored) {
                    }
                    return bundleFile;
                }
            }

            File tmpFile = new File(certsDir, "android-ca-bundle.pem.tmp");
            try (FileOutputStream fos = new FileOutputStream(tmpFile)) {
                fos.write(combined);
                fos.getFD().sync();
            }
            try {
                Os.chmod(tmpFile.getAbsolutePath(), 0644);
            } catch (Throwable ignored) {
            }
            if (!tmpFile.renameTo(bundleFile)) {
                tmpFile.delete();
                Log.w(TAG, "Failed to rename android-ca-bundle.pem.tmp; falling back to system CA bundle");
                return systemCertFile;
            }
            Log.i(TAG, "Prepared combined BYOM + Android SSL_CERT_FILE (" + parsed.size()
                    + " local CA cert): " + bundleFile.getAbsolutePath());
            return bundleFile;
        } catch (Throwable t) {
            Log.w(TAG, "ensureMergedCaBundle fallback to system CA bundle: " + t.getMessage());
            return systemCertFile;
        }
    }

    private static void reapStaleSameUidGateway(File filesDir) {
        try {
            List<Integer> stale = findSameUidGatewayPids(filesDir);
            if (stale.isEmpty()) {
                return;
            }
            Log.w(TAG, "Reaping stale same-UID BYOM gateway process(es): " + stale);
            for (Integer pid : stale) {
                try {
                    Os.kill(pid, OsConstants.SIGTERM);
                } catch (Throwable ignored) {
                }
            }
            long deadline = System.currentTimeMillis() + 350L;
            while (System.currentTimeMillis() < deadline) {
                if (findSameUidGatewayPids(filesDir).isEmpty()) {
                    return;
                }
                ProcessUtils.sleep(35);
            }
            for (Integer pid : findSameUidGatewayPids(filesDir)) {
                try {
                    Os.kill(pid, OsConstants.SIGKILL);
                } catch (Throwable ignored) {
                }
            }
            ProcessUtils.sleep(40);
        } catch (Throwable ignored) {
        }
    }

    private static List<Integer> findSameUidGatewayPids(File filesDir) {
        List<Integer> out = new ArrayList<>();
        try {
            int myUid = Os.getuid();
            int myPid = Os.getpid();
            String filesPath = filesDir.getAbsolutePath();
            File procDir = new File("/proc");
            String[] entries = procDir.list();
            if (entries == null) {
                return out;
            }
            for (String entry : entries) {
                if (entry == null || entry.isEmpty() || !Character.isDigit(entry.charAt(0))) {
                    continue;
                }
                int pid;
                try {
                    pid = Integer.parseInt(entry);
                } catch (NumberFormatException ignored) {
                    continue;
                }
                if (pid <= 1 || pid == myPid) {
                    continue;
                }
                File pidDir = new File(procDir, entry);
                try {
                    StructStat st = Os.stat(pidDir.getAbsolutePath());
                    if (st == null || st.st_uid != myUid) {
                        continue;
                    }
                } catch (Throwable ignored) {
                    continue;
                }
                byte[] raw = readAllBytes(new File(pidDir, "cmdline"), 4096);
                if (raw.length == 0) {
                    continue;
                }
                for (int i = 0; i < raw.length; i++) {
                    if (raw[i] == 0) {
                        raw[i] = ' ';
                    }
                }
                String cmdline = new String(raw, StandardCharsets.UTF_8);
                if (cmdline.contains(BINARY_NAME)
                        && cmdline.contains(" serve ")
                        && cmdline.contains(filesPath)) {
                    out.add(pid);
                }
            }
        } catch (Throwable ignored) {
        }
        return out;
    }

    private static File ensureLoopbackConfig(File byomDir, int port) throws IOException {
        File cfg = new File(byomDir, "config.json");
        if (!cfg.isFile()) {
            String initial = "{\n  \"server\": {\n    \"host\": \"127.0.0.1\",\n    \"port\": "
                    + port + "\n  }\n}\n";
            try (FileOutputStream fos = new FileOutputStream(cfg)) {
                fos.write(initial.getBytes(StandardCharsets.UTF_8));
            }
            return cfg;
        }
        byte[] raw = readAllBytes(cfg, 1024 * 1024);
        String content = new String(raw, StandardCharsets.UTF_8);
        if (!content.contains("\"127.0.0.1\"")) {
            throw new IOException("BYOM config.json must bind server.host to 127.0.0.1: " + cfg.getAbsolutePath());
        }
        return cfg;
    }

    private static byte[] readAllBytes(File file, int maxBytes) throws IOException {
        try (FileInputStream fis = new FileInputStream(file)) {
            int cap = (int) Math.min(Math.max(file.length(), 4096L), (long) maxBytes);
            ByteArrayOutputStream bos = new ByteArrayOutputStream(Math.min(cap, 65536));
            byte[] buf = new byte[8192];
            int total = 0;
            int n;
            while (total < maxBytes && (n = fis.read(buf, 0, Math.min(buf.length, maxBytes - total))) != -1) {
                bos.write(buf, 0, n);
                total += n;
            }
            return bos.toByteArray();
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
