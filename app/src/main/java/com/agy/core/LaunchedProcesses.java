package com.agy.core;

import com.agy.util.ProcessUtils;

/** Holds the supervised child processes belonging to one launch generation. */
public final class LaunchedProcesses {

    public final Process core;
    public final Process gateway;

    public LaunchedProcesses(Process core, Process gateway) {
        this.core = core;
        this.gateway = gateway;
    }

    /** Stops core first, then gateway (if present). */
    public void stopAll() {
        stopQuietly(core);
        stopQuietly(gateway);
    }

    public static void stopQuietly(Process proc) {
        if (proc == null) {
            return;
        }
        try {
            ProcessUtils.terminateAndWait(proc, 450L, 450L);
        } catch (Throwable ignored) {
        }
    }
}
