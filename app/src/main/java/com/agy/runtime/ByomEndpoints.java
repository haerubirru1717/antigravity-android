package com.agy.runtime;

/** Verified local endpoint mapping for BYOM gateway mode. */
public final class ByomEndpoints {

    public final String api;
    public final String cloud;
    public final String aicode;

    public ByomEndpoints(String api, String cloud, String aicode) {
        this.api = api;
        this.cloud = cloud;
        this.aicode = aicode;
    }

    public static ByomEndpoints localGateway(int port) {
        String base = "http://127.0.0.1:" + port;
        return new ByomEndpoints(base, base, base);
    }
}
