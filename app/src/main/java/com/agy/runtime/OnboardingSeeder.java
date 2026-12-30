package com.agy.runtime;

import android.content.Context;
import android.util.Log;

import com.agy.core.ByomGatewayLauncher;
import com.agy.oauth.OAuthTokenStore;
import com.agy.util.AtomicFileWriter;
import com.agy.util.FileModeUtil;
import com.agy.util.IoUtil;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.UUID;
import java.util.regex.Matcher;

/**
 * Materializes a fully-onboarded state before the core starts, so the Welcome
 * wizard is skipped. Idempotent and non-destructive: only writes when the
 * target is absent (or a zero-byte stub).
 */
public final class OnboardingSeeder {

    private static final String TAG = "OnboardingSeeder";
    public static final String SEED_TEMPLATE_UUID = "5b21c18a-32a1-46bf-95f3-19a809c25df0";

    private OnboardingSeeder() {
    }

    public static void seed(Context appContext, File appData, File projects) {
        try {
            if (!appData.exists() && !appData.mkdirs()) {
                Log.w(TAG, "cannot create " + appData);
                return;
            }
            File jetskiPb = new File(appData, "jetski_state.pbtxt");
            File agyPb = new File(appData, "antigravity_state.pbtxt");
            seedStateFile(appContext, "jetski_state.pbtxt", jetskiPb);
            seedStateFile(appContext, "antigravity_state.pbtxt", agyPb);
            ensureUniqueDeviceInstallationUuid(appContext, appData, jetskiPb, agyPb);
            new File(appData, "plugins").mkdirs();
            new File(appData, "skills").mkdirs();

            // Seed default agent rules (AGENTS.md) and Android runtime settings into ~/.gemini/config/
            File configDir = projects.getParentFile();
            if (configDir != null && (configDir.isDirectory() || configDir.mkdirs())) {
                seedStateFile(appContext, "AGENTS.md", new File(configDir, "AGENTS.md"));
                new File(configDir, "plugins").mkdirs();
                new File(configDir, "skills").mkdirs();
                new File(configDir, "agents").mkdirs();
                new File(configDir, "sidecars").mkdirs();
                seedAndroidRuntimeAndConfig(appContext, configDir);
            }

            // The project store resolves its projects here; without the
            // pseudo-project file it logs project_store_get_file_missing.
            if (!projects.exists() && !projects.mkdirs()) {
                Log.w(TAG, "cannot create " + projects);
                return;
            }
            File outside = new File(projects, "outside-of-project.json");
            if (!outside.isFile()) {
                AtomicFileWriter.writeText(outside, "{}\n");
            }
            if (!isKernelUserNsSupported()) {
                migrateProjectSandboxSettings(projects);
            }
        } catch (Exception e) {
            Log.w(TAG, "onboarding seed failed (continuing): " + e.getMessage());
        }
    }

    private static void seedAndroidRuntimeAndConfig(Context appContext, File configDir) {
        try {
            File filesDir = appContext.getFilesDir();
            File prefixDir = new File(filesDir, "usr");
            File prefixBin = new File(prefixDir, "bin");
            File runtimeBin = new File(filesDir, RuntimePaths.BIN_DIR);
            File pluginsDir = new File(configDir, "plugins");

            // Strip incompatible desktop Electron sidecars inside any existing plugin dirs
            File[] pluginDirs = pluginsDir.listFiles();
            if (pluginDirs != null) {
                for (File pd : pluginDirs) {
                    if (pd.isDirectory()) {
                        deleteRecursive(new File(pd, "sidecars"));
                    }
                }
            }

            File tmpRun = new File(prefixDir, "tmp/run");
            if (tmpRun.isDirectory() || tmpRun.mkdirs()) {
                try {
                    android.system.Os.chmod(tmpRun.getAbsolutePath(), 0700);
                } catch (Throwable ignored) {
                }
            }
            for (String gdir : new String[]{"tmp/ghidra-temp", "tmp/ghidra-cache", "tmp/ghidra-settings"}) {
                new File(prefixDir, gdir).mkdirs();
            }

            // Clean up any residual $PREFIX/Ghidra directory or leftover cached .deb files
            deleteRecursive(new File(prefixDir, "Ghidra"));
            File pkgCache = new File(prefixDir, "var/lib/pkg/cache");
            File[] cachedDebs = pkgCache.listFiles();
            if (cachedDebs != null) {
                for (File cf : cachedDebs) {
                    if (cf.isFile() && cf.getName().endsWith(".deb")) {
                        cf.delete();
                    }
                }
            }

            // If Ghidra 12.1.4 is already extracted on disk, ensure its analyzeHeadless wrappers in both
            // $PREFIX/bin and $HOME/runtime/bin have JDK_JAVA_OPTIONS and dot-free temp dirs configured.
            File ghidraRoot = new File(prefixDir, "opt/ghidra/ghidra_12.1.4_PUBLIC");
            File ghidraSupportHeadless = new File(ghidraRoot, "support/analyzeHeadless");
            if (ghidraSupportHeadless.isFile()) {
                String headlessScript = "#!/system/bin/sh\n"
                        + "export HOME=\"" + filesDir.getAbsolutePath() + "\"\n"
                        + "export PREFIX=\"" + prefixDir.getAbsolutePath() + "\"\n"
                        + "export JAVA_HOME=\"" + new File(prefixDir, "lib/jvm/java-21-openjdk").getAbsolutePath() + "\"\n"
                        + "export LD_LIBRARY_PATH=\"$PREFIX/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}\"\n"
                        + "export PATH=\"$PREFIX/bin:$HOME/runtime/bin:$JAVA_HOME/bin:/system/bin\"\n"
                        + "export TMPDIR=\"${TMPDIR:-$PREFIX/tmp}\"\n"
                        + "export JDK_JAVA_OPTIONS=\"-Duser.home=$HOME -Djava.io.tmpdir=$PREFIX/tmp\"\n"
                        + "mkdir -p \"$TMPDIR/ghidra-temp\" \"$TMPDIR/ghidra-cache\" \"$TMPDIR/ghidra-settings\"\n"
                        + "exec \"$PREFIX/bin/bash\" \"" + ghidraSupportHeadless.getAbsolutePath() + "\" \"$@\"\n";
                for (File dst : new File[]{new File(prefixBin, "analyzeHeadless"), new File(runtimeBin, "analyzeHeadless")}) {
                    if (dst.getParentFile() != null && (dst.getParentFile().isDirectory() || dst.getParentFile().mkdirs())) {
                        dst.delete();
                        AtomicFileWriter.writeText(dst, headlessScript);
                        FileModeUtil.setExec(dst);
                    }
                }
            }

            // Configure ~/.gemini/config/config.json:
            // 1. Clean up legacy pre-seeded disabled craft-anything (.bundled_version) so Craft Anything + Ghidra
            //    is managed cleanly via the 'Built for Android' Marketplace shelf (enabled=true on install).
            // 2. Seed Android-compatible userSettings (enableTerminalSandbox=false & MCP tool grants).
            File configJson = new File(configDir, "config.json");
            JSONObject root = new JSONObject();
            if (configJson.isFile() && configJson.length() > 0) {
                try (InputStream in = new FileInputStream(configJson)) {
                    String existing = IoUtil.readAll(in, "UTF-8").trim();
                    if (!existing.isEmpty()) {
                        root = new JSONObject(existing);
                    }
                } catch (Exception ignored) {
                    root = new JSONObject();
                }
            }
            boolean modified = false;

            File byomBin = new File(runtimeBin, ByomGatewayLauncher.BINARY_NAME);
            if (byomBin.isFile()) {
                if (seedByomBuiltinPlugin(filesDir, byomBin, pluginsDir, root)) {
                    modified = true;
                }
            }

            File craftTargetDir = new File(pluginsDir, "craft-anything");
            File legacyBundledMarker = new File(craftTargetDir, ".bundled_version");
            if (legacyBundledMarker.isFile()) {
                JSONObject plugins = root.optJSONObject("plugins");
                JSONObject craftEntry = plugins != null ? plugins.optJSONObject("craft-anything") : null;
                boolean userEnabledOrInstalledFromMp = craftEntry != null
                        && (craftEntry.optBoolean("enabled", false) || craftEntry.has("installedFrom"));
                if (!userEnabledOrInstalledFromMp) {
                    deleteRecursive(craftTargetDir);
                    new File(runtimeBin, "craft-anything-cli").delete();
                    new File(runtimeBin, "craft-ghidra-setup").delete();
                    if (plugins != null && plugins.has("craft-anything")) {
                        plugins.remove("craft-anything");
                        modified = true;
                    }
                    Log.i(TAG, "removed legacy disabled bundled craft-anything stub (now managed via Marketplace)");
                } else {
                    legacyBundledMarker.delete();
                    if (craftEntry != null && !craftEntry.has("installedFrom")) {
                        JSONObject from = new JSONObject();
                        from.put("id", "antigravity-plugins-official/plugin/craft-anything");
                        from.put("marketplace", "antigravity-plugins-official");
                        from.put("version", "0.4.0-r8");
                        craftEntry.put("installedFrom", from);
                        modified = true;
                    }
                }
            }

            JSONObject userSettings = root.optJSONObject("userSettings");
            if (userSettings == null) {
                userSettings = new JSONObject();
                root.put("userSettings", userSettings);
                modified = true;
            }
            boolean userNsSupported = isKernelUserNsSupported();
            if (!userNsSupported) {
                if (!userSettings.has("enableTerminalSandbox") || userSettings.optBoolean("enableTerminalSandbox", true)) {
                    userSettings.put("enableTerminalSandbox", false);
                    modified = true;
                }
                if (!userSettings.has("sandboxEnabledAtV2Migration") || userSettings.optBoolean("sandboxEnabledAtV2Migration", true)) {
                    userSettings.put("sandboxEnabledAtV2Migration", false);
                    modified = true;
                }
                String autoPolicy = userSettings.optString("autoExecutionPolicy", "");
                if (autoPolicy.isEmpty()
                        || "CASCADE_COMMANDS_AUTO_EXECUTION_UNSPECIFIED".equals(autoPolicy)
                        || "CASCADE_COMMANDS_AUTO_EXECUTION_PROCEED_IN_SANDBOX".equals(autoPolicy)
                        || "CASCADE_COMMANDS_AUTO_EXECUTION_AUTO".equals(autoPolicy)) {
                    userSettings.put("autoExecutionPolicy", "CASCADE_COMMANDS_AUTO_EXECUTION_OFF");
                    modified = true;
                }
                String preset = userSettings.optString("permissionPreset", "");
                if (preset.isEmpty()
                        || "AGENT_PERMISSION_PRESET_UNSPECIFIED".equals(preset)
                        || "AGENT_PERMISSION_PRESET_DEFAULT".equals(preset)
                        || "AGENT_PERMISSION_PRESET_AUTO".equals(preset)
                        || "AGENT_PERMISSION_PRESET_VETTED".equals(preset)) {
                    userSettings.put("permissionPreset", "AGENT_PERMISSION_PRESET_REQUEST_REVIEW");
                    modified = true;
                }
            }
            if (!userSettings.has("nonWorkspaceFileAccessPolicy")) {
                userSettings.put("nonWorkspaceFileAccessPolicy", "AGENT_SETTING_POLICY_ALLOW");
                modified = true;
            }
            if (!userSettings.has("permissionGrantsV2Migrated")) {
                userSettings.put("permissionGrantsV2Migrated", true);
                modified = true;
            }
            JSONObject grants = userSettings.optJSONObject("globalPermissionGrants");
            if (grants == null) {
                grants = new JSONObject();
                JSONArray allow = new JSONArray();
                allow.put("mcp(mcp(*))");
                grants.put("allow", allow);
                userSettings.put("globalPermissionGrants", grants);
                modified = true;
            }

            if (modified) {
                AtomicFileWriter.writeText(configJson, root.toString(2) + "\n");
                Log.i(TAG, "updated " + configJson + " (Android sandbox/MCP settings)");
            }
        } catch (Exception e) {
            Log.w(TAG, "seedAndroidRuntimeAndConfig notice: " + e.getMessage());
        }
    }

    private static void seedStateFile(Context appContext, String assetName, File target)
            throws Exception {
        if (target.isFile() && target.length() > 0) {
            if (assetName.endsWith(".pbtxt")) {
                try (InputStream existingIn = new FileInputStream(target)) {
                    String existing = IoUtil.readAll(existingIn, "UTF-8");
                    if (!existing.contains("user_config_migrated:") || !existing.contains("enable_terminal_sandbox:")) {
                        StringBuilder sb = new StringBuilder(existing);
                        if (!existing.endsWith("\n")) {
                            sb.append("\n");
                        }
                        if (!existing.contains("user_config_migrated:")) {
                            sb.append("user_config_migrated: true\n");
                        }
                        if (!existing.contains("enable_terminal_sandbox:")) {
                            sb.append("# user_settings: { enable_terminal_sandbox: false }\n");
                        }
                        AtomicFileWriter.writeText(target, sb.toString());
                        Log.i(TAG, "updated existing state with Android sandbox migration: " + target);
                    }
                } catch (Exception ignored) {
                }
            } else if ("AGENTS.md".equals(assetName)) {
                try (InputStream existingIn = new FileInputStream(target)) {
                    String existing = IoUtil.readAll(existingIn, "UTF-8");
                    String versionTag = "(v" + RuntimeConfig.CORE_VERSION + ")";
                    boolean outdatedBundledGuide = existing.contains("Antigravity Android")
                            && !existing.contains(versionTag);
                    if (!existing.contains("mcp_browser_page_snapshot") || outdatedBundledGuide) {
                        try (InputStream seedIn = appContext.getAssets().open(
                                RuntimePaths.SEED_ASSET + "/" + assetName)) {
                            String fresh = localizeSeedContent(
                                    appContext, assetName, IoUtil.readAll(seedIn, "UTF-8"));
                            AtomicFileWriter.writeText(target, fresh);
                            Log.i(TAG, "upgraded AGENTS.md to " + versionTag + ": " + target);
                        }
                        return;
                    }
                    String localized = localizeSeedContent(appContext, assetName, existing);
                    if (!localized.equals(existing)) {
                        AtomicFileWriter.writeText(target, localized);
                        Log.i(TAG, "repaired package paths in existing AGENTS.md: " + target);
                        return;
                    }
                } catch (Exception ignored) {
                }
            }
            Log.i(TAG, "state present; left untouched: " + target);
            return;
        }
        try (InputStream in = appContext.getAssets().open(
                RuntimePaths.SEED_ASSET + "/" + assetName)) {
            String content = localizeSeedContent(appContext, assetName, IoUtil.readAll(in, "UTF-8"));
            AtomicFileWriter.writeText(target, content);
        }
        Log.i(TAG, "seeded onboarding state (was missing): " + target);
    }

    private static String localizeSeedContent(Context appContext, String assetName, String content) {
        if (!"AGENTS.md".equals(assetName) || appContext == null || content == null) {
            return content;
        }
        String pkg = appContext.getPackageName();
        String homePath = appContext.getFilesDir().getAbsolutePath();
        if ("com.agy".equals(pkg) && "/data/user/0/com.agy/files".equals(homePath)) {
            return content;
        }
        return content
                .replace("/data/user/0/com.agy/files", homePath)
                .replace("/data/data/com.agy/files", "/data/data/" + pkg + "/files")
                .replace("`com.agy`", "`" + pkg + "`")
                .replaceAll("(?<=package )com\\.agy(?![.\\w-])", Matcher.quoteReplacement(pkg));
    }

    /**
     * Ensures every device has a unique cryptographic installation_uuid in
     * antigravity_state.pbtxt / jetski_state.pbtxt (used as the Remote Control
     * Host instanceId). If {@code installation_id} already exists on disk (used by
     * composite_token_storage to encrypt the OAuth token), it is preserved verbatim
     * and reused to replace any leftover {@link #SEED_TEMPLATE_UUID} in *.pbtxt so
     * upgraded installs also receive a unique Host ID without invalidating login.
     */
    private static void ensureUniqueDeviceInstallationUuid(Context appContext,
                                                          File appData,
                                                          File jetskiPb,
                                                          File agyPb) {
        try {
            File installIdFile = new File(appData, "installation_id");
            String existingId = null;
            if (installIdFile.isFile() && installIdFile.length() >= 32 && installIdFile.length() <= 64) {
                try (InputStream in = new FileInputStream(installIdFile)) {
                    existingId = IoUtil.readAll(in, "UTF-8").trim();
                } catch (Exception ignored) {
                }
            }
            boolean hasExistingToken = OAuthTokenStore.hasToken(appContext);
            boolean idMissingOrTemplate = existingId == null || existingId.isEmpty()
                    || SEED_TEMPLATE_UUID.equalsIgnoreCase(existingId);

            String agyTxt = readTextQuietly(agyPb);
            String jetskiTxt = readTextQuietly(jetskiPb);
            boolean pbHasTemplate = (agyTxt != null && agyTxt.contains(SEED_TEMPLATE_UUID))
                    || (jetskiTxt != null && jetskiTxt.contains(SEED_TEMPLATE_UUID));

            if (!idMissingOrTemplate && !pbHasTemplate) {
                return;
            }

            String deviceUuid;
            if (!idMissingOrTemplate) {
                deviceUuid = existingId;
            } else {
                deviceUuid = UUID.randomUUID().toString();
                // Only write installation_id when missing (or template while logged out) so we
                // never clobber an active encrypted OAuth token key.
                if (!installIdFile.isFile() || !hasExistingToken) {
                    AtomicFileWriter.writeText(installIdFile, deviceUuid);
                }
            }

            if (agyTxt != null && agyTxt.contains(SEED_TEMPLATE_UUID)) {
                AtomicFileWriter.writeText(agyPb, agyTxt.replace(SEED_TEMPLATE_UUID, deviceUuid));
            }
            if (jetskiTxt != null && jetskiTxt.contains(SEED_TEMPLATE_UUID)) {
                AtomicFileWriter.writeText(jetskiPb, jetskiTxt.replace(SEED_TEMPLATE_UUID, deviceUuid));
            }
            Log.i(TAG, "synchronized unique per-device installation_uuid");
        } catch (Exception e) {
            Log.w(TAG, "ensureUniqueDeviceInstallationUuid notice: " + e.getMessage());
        }
    }

    private static boolean seedByomBuiltinPlugin(File filesDir,
                                                 File byomBin,
                                                 File pluginsDir,
                                                 JSONObject root) {
        boolean configChanged = false;
        try {
            File pluginDir = new File(pluginsDir, "agy-byom");
            File rulesDir = new File(pluginDir, "rules");
            File skillDir = new File(pluginDir, "skills/byom-image-gen");
            rulesDir.mkdirs();
            skillDir.mkdirs();

            JSONObject manifest = new JSONObject();
            manifest.put("name", "agy-byom");
            manifest.put("displayName", "BYOM Gateway & Image Studio");
            manifest.put("version", "1.5.13-b13");
            manifest.put("description",
                    "Local BYOM multi-provider telemetry and native image generation & editing MCP tools "
                            + "(Mistral FLUX multi-account pool, ChatGPT Codex OAuth gpt-image-2, Fireworks AI FLUX.1, and OpenAI Images).");
            JSONObject author = new JSONObject();
            author.put("name", "Antigravity Dev BYOM");
            manifest.put("author", author);
            writeTextIfChanged(new File(pluginDir, "plugin.json"), manifest.toString(2) + "\n");

            File byomConfig = new File(ByomGatewayLauncher.getByomDir(filesDir), "config.json");
            JSONObject mcpRoot = new JSONObject();
            JSONObject mcpServers = new JSONObject();
            JSONObject srv = new JSONObject();
            srv.put("command", byomBin.getAbsolutePath());
            JSONArray args = new JSONArray();
            args.put("mcp");
            args.put("--config");
            args.put(byomConfig.getAbsolutePath());
            srv.put("args", args);
            mcpServers.put("agy-byom", srv);
            mcpRoot.put("mcpServers", mcpServers);
            writeTextIfChanged(new File(pluginDir, "mcp_config.json"), mcpRoot.toString(2) + "\n");

            String ruleMd = "# BYOM Multi-Provider Image Generation & Telemetry Rules\n\n"
                    + "When the `agy-byom` plugin is enabled in Antigravity Dev:\n\n"
                    + "1. **Native Image Generation & Editing for ALL Chat Models (`byom_generate_image`):**\n"
                    + "   - Every active chat model (including Mistral, DeepSeek, GLM, Qwen, Claude, and Codex) CAN generate and edit real images using the user's connected BYOM providers.\n"
                    + "   - Whenever the user asks to create, draw, illustrate, render, or edit an image/icon/mockup asset, read `<appDataDir>/mcp/agy-byom_agy-byom/byom_generate_image.json` (if lazy-loaded) and call `call_mcp_tool` with `ServerName: \"agy-byom_agy-byom\"` and `ToolName: \"byom_generate_image\"`.\n"
                    + "   - Pass `prompt`, `output_path` (ending in `.png`, `.jpg`, `.jpeg`, or `.webp` — e.g. inside the conversation artifact directory `<appDataDir>/brain/<conversation-id>/` or the user's project folder), optional `aspect_ratio` (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`), and optional `provider` (`auto`, `mistral`, `codex`, `fireworks`, `openai`).\n"
                    + "   - For **editing or restyling existing local images**, pass `input_image_paths` (up to 4 PNG/JPEG/WEBP paths); `auto` automatically routes image editing to ChatGPT Codex OAuth (`gpt-image-2`).\n"
                    + "2. **BYOM Gateway Observability:**\n"
                    + "   - Use `byom_status`, `byom_stats`, `byom_routes`, and `byom_models` on `agy-byom_agy-byom` when inspecting live BYOM provider health, pool usage, or configured models.\n";
            writeTextIfChanged(new File(rulesDir, "AGENTS.md"), ruleMd);

            String skillMd = "---\n"
                    + "name: byom-image-gen\n"
                    + "description: Generate new images or edit existing local images using connected BYOM providers (Mistral FLUX multi-account pool, ChatGPT Codex OAuth gpt-image-2, Fireworks AI FLUX.1, and OpenAI Images) via the byom_generate_image MCP tool.\n"
                    + "---\n\n"
                    + "# BYOM Multi-Provider Image Generation (`byom_generate_image`)\n\n"
                    + "## Overview\n"
                    + "The `agy-byom_agy-byom` MCP server connects directly to the local BYOM gateway (`127.0.0.1:24180`) to generate and edit images without dumping bulky base64 strings into context.\n\n"
                    + "## Workflow\n"
                    + "1. Read the lazy MCP tool schema first if needed:\n"
                    + "   `<appDataDir>/mcp/agy-byom_agy-byom/byom_generate_image.json`\n"
                    + "2. Call `call_mcp_tool`:\n"
                    + "   - `ServerName`: `\"agy-byom_agy-byom\"`\n"
                    + "   - `ToolName`: `\"byom_generate_image\"`\n"
                    + "   - `Arguments`:\n"
                    + "     - `prompt` (required): Rich visual description (lighting, style, subject, composition).\n"
                    + "     - `output_path` (required): Local destination ending in `.png`, `.jpg`, `.jpeg`, or `.webp`.\n"
                    + "     - `provider` (optional): `\"auto\"` (default: follows BYOM Studio Image Engine setting with multi-account round-robin & cross-provider failover), `\"mistral\"` (Black Forest Labs FLUX), `\"codex\"` (ChatGPT OAuth `gpt-image-2`), `\"fireworks\"` (`FLUX.1`), or `\"openai\"` (`gpt-image-1`).\n"
                    + "     - `aspect_ratio` (optional): `\"1:1\"` (default), `\"16:9\"`, `\"9:16\"`, `\"4:3\"`, or `\"3:4\"`.\n"
                    + "     - `input_image_paths` (optional): Array of up to 4 local PNG/JPEG/WEBP paths for image editing via `codex` (`gpt-image-2`).\n"
                    + "3. Inspect the returned `savedPath` visually with `read_file` if quality verification is needed, or embed it in an artifact if saved inside `<appDataDir>/brain/<conversation-id>/`.\n";
            writeTextIfChanged(new File(skillDir, "SKILL.md"), skillMd);

            JSONObject plugins = root.optJSONObject("plugins");
            if (plugins == null) {
                plugins = new JSONObject();
                root.put("plugins", plugins);
                configChanged = true;
            }
            JSONObject entry = plugins.optJSONObject("agy-byom");
            if (entry == null) {
                entry = new JSONObject();
                entry.put("enabled", true);
                plugins.put("agy-byom", entry);
                configChanged = true;
            } else if (!entry.has("enabled")) {
                entry.put("enabled", true);
                configChanged = true;
            }
        } catch (Exception e) {
            Log.w(TAG, "seedByomBuiltinPlugin notice: " + e.getMessage());
        }
        return configChanged;
    }

    private static void writeTextIfChanged(File target, String content) throws Exception {
        String existing = readTextQuietly(target);
        if (content.equals(existing)) {
            return;
        }
        AtomicFileWriter.writeText(target, content);
    }

    private static String readTextQuietly(File file) {
        if (file == null || !file.isFile() || file.length() == 0) {
            return null;
        }
        try (InputStream in = new FileInputStream(file)) {
            return IoUtil.readAll(in, "UTF-8");
        } catch (Exception ignored) {
            return null;
        }
    }

    private static boolean isKernelUserNsSupported() {
        try {
            File maxUserNs = new File("/proc/sys/user/max_user_namespaces");
            if (!maxUserNs.isFile()) {
                return false;
            }
            try (InputStream in = new FileInputStream(maxUserNs)) {
                String val = IoUtil.readAll(in, "UTF-8").trim();
                return !val.isEmpty() && !"0".equals(val);
            }
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static void migrateProjectSandboxSettings(File projectsDir) {
        File[] files = projectsDir.listFiles();
        if (files == null) {
            return;
        }
        for (File pf : files) {
            if (!pf.isFile() || !pf.getName().endsWith(".json") || "outside-of-project.json".equals(pf.getName())) {
                continue;
            }
            try {
                String raw;
                try (InputStream in = new FileInputStream(pf)) {
                    raw = IoUtil.readAll(in, "UTF-8").trim();
                }
                if (raw.isEmpty()) {
                    continue;
                }
                JSONObject proj = new JSONObject(raw);
                JSONObject settings = proj.optJSONObject("settings");
                if (settings == null) {
                    continue;
                }
                boolean changed = false;
                if (settings.optBoolean("sandboxMode", false)) {
                    settings.put("sandboxMode", false);
                    changed = true;
                }
                String autoPolicy = settings.optString("autoExecutionPolicy", "");
                if ("CASCADE_COMMANDS_AUTO_EXECUTION_PROCEED_IN_SANDBOX".equals(autoPolicy)
                        || "CASCADE_COMMANDS_AUTO_EXECUTION_AUTO".equals(autoPolicy)) {
                    settings.put("autoExecutionPolicy", "CASCADE_COMMANDS_AUTO_EXECUTION_OFF");
                    changed = true;
                }
                String preset = settings.optString("permissionPreset", "");
                if ("AGENT_PERMISSION_PRESET_DEFAULT".equals(preset)
                        || "AGENT_PERMISSION_PRESET_AUTO".equals(preset)
                        || "AGENT_PERMISSION_PRESET_VETTED".equals(preset)) {
                    settings.put("permissionPreset", "AGENT_PERMISSION_PRESET_REQUEST_REVIEW");
                    changed = true;
                }
                if (changed) {
                    AtomicFileWriter.writeText(pf, proj.toString(2) + "\n");
                    Log.i(TAG, "migrated project sandbox settings for Android kernel: " + pf.getName());
                }
            } catch (Exception ignored) {
            }
        }
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) {
            return;
        }
        File[] children = f.listFiles();
        if (children != null) {
            for (File c : children) {
                deleteRecursive(c);
            }
        }
        f.delete();
    }
}
