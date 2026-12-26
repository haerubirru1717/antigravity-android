package main

import (
	"context"
	"fmt"
	"net"
	"os"
	"strings"
	"sync/atomic"
	"time"
)

const androidDnsFixSentinel = "agy-android-dns-fix-v1"

var androidDnsCounter atomic.Uint32

func readAndroidNameservers() []string {
	var v4, v6 []string
	seen := make(map[string]bool)
	add := func(ip string) {
		ip = strings.TrimSpace(ip)
		if ip == "" || ip == "::1" || ip == "127.0.0.1" {
			return
		}
		hp := net.JoinHostPort(ip, "53")
		if seen[hp] {
			return
		}
		seen[hp] = true
		if strings.Contains(ip, ":") {
			v6 = append(v6, hp)
		} else {
			v4 = append(v4, hp)
		}
	}
	for _, p := range []string{"etc/resolv.conf", "/etc/resolv.conf"} {
		raw, err := os.ReadFile(p)
		if err != nil {
			continue
		}
		for _, line := range strings.Split(string(raw), "\n") {
			fields := strings.Fields(line)
			if len(fields) >= 2 && fields[0] == "nameserver" {
				add(fields[1])
			}
		}
		if len(v4)+len(v6) > 0 {
			break
		}
	}
	// Prioritize IPv4 nameservers, then public IPv4 fallbacks, then IPv6.
	out := make([]string, 0, len(v4)+len(v6)+2)
	out = append(out, v4...)
	for _, fb := range []string{"8.8.8.8:53", "1.1.1.1:53"} {
		if !seen[fb] {
			seen[fb] = true
			out = append(out, fb)
		}
	}
	out = append(out, v6...)
	return out
}

func init() {
	net.DefaultResolver = &net.Resolver{
		PreferGo: true,
		Dial: func(ctx context.Context, network, address string) (net.Conn, error) {
			servers := readAndroidNameservers()
			if len(servers) == 0 {
				return nil, fmt.Errorf("%s: no nameservers available", androidDnsFixSentinel)
			}
			start := int(androidDnsCounter.Add(1)-1) % len(servers)
			d := net.Dialer{Timeout: 4 * time.Second}
			var lastErr error
			for i := 0; i < len(servers); i++ {
				ns := servers[(start+i)%len(servers)]
				conn, err := d.DialContext(ctx, network, ns)
				if err == nil {
					return conn, nil
				}
				lastErr = err
			}
			return nil, fmt.Errorf("%s: %w", androidDnsFixSentinel, lastErr)
		},
	}
}
