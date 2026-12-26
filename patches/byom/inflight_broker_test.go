package server

import (
	"testing"
	"time"
)

func TestInFlightBrokerStartEndAndSnapshot(t *testing.T) {
	var b inFlightBroker
	ch, unsub := b.Subscribe()
	defer unsub()

	b.Start(InFlightEvent{
		ID:          "req_live_1",
		ProviderID:  "mistral-2",
		ModelID:     "mistral-large-4",
		ModelRef:    "mistral-2/mistral-large-4",
		RouteReason: "pool:round-robin",
	})

	select {
	case ev := <-ch:
		if !ev.Active || ev.ProviderID != "mistral-2" || ev.ID != "req_live_1" {
			t.Fatalf("unexpected start event: %+v", ev)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for inflight start event")
	}

	snap := b.Snapshot()
	if len(snap) != 1 || snap[0].ProviderID != "mistral-2" || !snap[0].Active {
		t.Fatalf("unexpected snapshot: %+v", snap)
	}

	b.End("req_live_1")
	select {
	case ev := <-ch:
		if ev.Active || ev.ID != "req_live_1" {
			t.Fatalf("unexpected end event: %+v", ev)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for inflight end event")
	}

	// Idempotent double-End must not emit a duplicate event.
	b.End("req_live_1")
	if len(b.Snapshot()) != 0 {
		t.Fatalf("expected empty snapshot after End, got %+v", b.Snapshot())
	}
}
