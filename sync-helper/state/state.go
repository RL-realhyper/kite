package state

import (
	"bytes"
	"cmp"
	"encoding/json"
	"maps"
	"time"
)

const (
	Bookmarks = "bookmarks"
	Order     = "order"
	Settings  = "settings"
	Devices   = "devices"
	Tabs      = "tabs"

	forgetAfter = 180 * 24 * time.Hour
	joiningTime = 1
)

type Record struct {
	Value  json.RawMessage `json:"v,omitempty"`
	Time   int64           `json:"t"`
	Device string          `json:"d"`
}

func (r Record) live() bool { return len(r.Value) > 0 }

func (r Record) compare(other Record) int {
	return cmp.Or(cmp.Compare(r.Time, other.Time), cmp.Compare(r.Device, other.Device), bytes.Compare(r.Value, other.Value))
}

type Records map[string]map[string]Record

type Contents map[string]map[string]json.RawMessage

type State struct {
	Device  string   `json:"device"`
	Joined  bool     `json:"joined"`
	Records Records  `json:"records"`
	Shadow  Contents `json:"shadow"`
	Clock   int64    `json:"clock"`
}

func New(device string, joined bool) *State {
	return &State{Device: device, Joined: joined, Records: Records{}, Shadow: Contents{}}
}

func (s *State) tick(now time.Time) int64 {
	s.Clock = max(s.Clock+1, now.UnixMilli())
	return s.Clock
}

func (s *State) put(collection, id string, value json.RawMessage, at int64) {
	if s.Records[collection] == nil {
		s.Records[collection] = map[string]Record{}
	}
	s.Records[collection][id] = Record{Value: value, Time: at, Device: s.Device}
}

func (s *State) Set(collection, id string, value any, now time.Time) bool {
	encoded, err := json.Marshal(value)
	if err != nil {
		return false
	}
	if value == nil {
		encoded = nil
	}
	if current, known := s.Records[collection][id]; known && bytes.Equal(current.Value, encoded) {
		return false
	}
	s.put(collection, id, encoded, s.tick(now))
	return true
}

func tidy(value json.RawMessage) json.RawMessage {
	var parsed any
	if json.Unmarshal(value, &parsed) != nil || parsed == nil {
		return nil
	}
	encoded, err := json.Marshal(parsed)
	if err != nil {
		return nil
	}
	return encoded
}

func (s *State) Observe(snapshot Contents, now time.Time) bool {
	view := s.View()
	changed := false
	for collection, items := range snapshot {
		if collection != Bookmarks && collection != Order && collection != Settings {
			continue
		}
		seen := make(map[string]json.RawMessage, len(items))
		before := s.Shadow[collection]
		for id, raw := range items {
			value := tidy(raw)
			if value == nil {
				continue
			}
			seen[id] = value
			if bytes.Equal(value, before[id]) || bytes.Equal(value, view[collection][id]) {
				continue
			}
			at := s.tick(now)
			if !s.Joined && collection == Settings {
				at = joiningTime
			}
			s.put(collection, id, value, at)
			changed = true
		}
		for id := range before {
			if _, kept := seen[id]; kept || view[collection][id] == nil {
				continue
			}
			s.put(collection, id, nil, s.tick(now))
			changed = true
		}
		s.Shadow[collection] = seen
	}
	return changed
}

func (s *State) Changes() Contents {
	changes := Contents{}
	for collection, wanted := range s.View() {
		have, watched := s.Shadow[collection]
		if !watched {
			continue
		}
		different := map[string]json.RawMessage{}
		for id, value := range wanted {
			if !bytes.Equal(value, have[id]) {
				different[id] = value
			}
		}
		for id := range have {
			if _, keep := wanted[id]; !keep {
				different[id] = json.RawMessage("null")
			}
		}
		if len(different) > 0 {
			changes[collection] = different
		}
	}
	return changes
}

func (s *State) Merge(incoming Records, now time.Time) bool {
	if !s.Joined {
		s.matchBookmarks(incoming)
		s.Joined = true
	}
	changed := false
	for collection, records := range incoming {
		for id, record := range records {
			s.Clock = max(s.Clock, record.Time)
			current, known := s.Records[collection][id]
			if known && record.compare(current) <= 0 {
				continue
			}
			if !known && !record.live() && expired(record, now) {
				continue
			}
			if s.Records[collection] == nil {
				s.Records[collection] = map[string]Record{}
			}
			s.Records[collection][id] = record
			changed = true
		}
	}
	return changed
}

func expired(record Record, now time.Time) bool {
	return now.Sub(time.UnixMilli(record.Time)) > forgetAfter
}

func (s *State) Forget(now time.Time) {
	for _, records := range s.Records {
		maps.DeleteFunc(records, func(_ string, record Record) bool { return !record.live() && expired(record, now) })
	}
}

func (s *State) Live(collection string) map[string]json.RawMessage {
	live := map[string]json.RawMessage{}
	for id, record := range s.Records[collection] {
		if record.live() {
			live[id] = record.Value
		}
	}
	return live
}

func (s *State) View() Contents {
	bookmarks, order := s.bookmarkView()
	return Contents{Bookmarks: bookmarks, Order: order, Settings: s.Live(Settings)}
}
