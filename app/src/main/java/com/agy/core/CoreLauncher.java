package com.agy.core;

import com.agy.runtime.ByomEndpoints;
import com.agy.runtime.RuntimeManager;

import java.io.File;
import java.io.IOException;

/** Installs (phase 1 + phase 2) then launches the patched core process (and optional BYOM gateway). */
public final class CoreLauncher {

    private CoreLauncher() {
    }

    public static LaunchedProcesses launch(RuntimeManager runtime, File filesDir) throws IOException {
        // Phase 1 only: extract + verify the core (fail-closed, throws on
        // corruption) and return. Never wait on the ~90 MB bionic env here.
        runtime.installCore();
        // Phase 2: env toolchain + bridges on a daemon thread, in parallel
        // with core startup. Best-effort; the core boots without it.
        runtime.installEnvInBackground();

        boolean byomEnabled = ByomGatewayLauncher.isEnabled(filesDir);
        Process gateway = null;
        ByomEndpoints endpoints = null;
        try {
            if (byomEnabled) {
                gateway = ByomGatewayLauncher.startAndAwaitReady(runtime, filesDir);
                endpoints = ByomGatewayLauncher.verifiedEndpoints();
            }
            String[] cmd = byomEnabled ? runtime.coreCommand(endpoints) : runtime.coreCommand();
            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.directory(filesDir);
            pb.redirectErrorStream(true);
            runtime.applyEnvironment(pb, endpoints);
            Process core = pb.start();
            return new LaunchedProcesses(core, gateway);
        } catch (IOException | RuntimeException e) {
            LaunchedProcesses.stopQuietly(gateway);
            throw e;
        }
    }
}
