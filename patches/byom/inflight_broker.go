package server

import "sync"

// InFlightEvent notifies live /api/v1/events SSE listeners the exact moment
// a routed attempt starts streaming to an upstream provider and when it ends.
type InFlightEvent struct {
	ID          string `json:"id"`
	ProviderID  string `json:"providerId"`
	AccountID   string `json:"accountId,omitempty"`
	ModelID     string `json:"modelId"`
	ModelRef    string `json:"modelRef"`
	RouteReason string `json:"routeReason"`
	Active      bool   `json:"active"`
}

// inFlightBroker is zero-value safe so tests constructing &Server{} never panic.
type inFlightBroker struct {
	mu     sync.Mutex
	active map[string]InFlightEvent
	subs   map[chan InFlightEvent]struct{}
}

func (b *inFlightBroker) Start(ev InFlightEvent) {
	ev.Active = true
	b.mu.Lock()
	if b.active == nil {
		b.active = make(map[string]InFlightEvent)
	}
	b.active[ev.ID] = ev
	b.broadcastLocked(ev)
	b.mu.Unlock()
}

func (b *inFlightBroker) End(id string) {
	b.mu.Lock()
	if b.active == nil {
		b.mu.Unlock()
		return
	}
	ev, ok := b.active[id]
	if !ok {
		b.mu.Unlock()
		return
	}
	delete(b.active, id)
	ev.Active = false
	b.broadcastLocked(ev)
	b.mu.Unlock()
}

func (b *inFlightBroker) Snapshot() []InFlightEvent {
	b.mu.Lock()
	defer b.mu.Unlock()
	if len(b.active) == 0 {
		return nil
	}
	out := make([]InFlightEvent, 0, len(b.active))
	for _, ev := range b.active {
		out = append(out, ev)
	}
	return out
}

func (b *inFlightBroker) Subscribe() (chan InFlightEvent, func()) {
	ch := make(chan InFlightEvent, 32)
	b.mu.Lock()
	if b.subs == nil {
		b.subs = make(map[chan InFlightEvent]struct{})
	}
	b.subs[ch] = struct{}{}
	b.mu.Unlock()
	return ch, func() {
		b.mu.Lock()
		if _, ok := b.subs[ch]; ok {
			delete(b.subs, ch)
			close(ch)
		}
		b.mu.Unlock()
	}
}

func (b *inFlightBroker) broadcastLocked(ev InFlightEvent) {
	for ch := range b.subs {
		select {
		case ch <- ev:
		default:
		}
	}
}
