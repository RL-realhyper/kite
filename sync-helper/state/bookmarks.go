package state

import (
	"cmp"
	"encoding/json"
	"slices"
)

var Roots = []string{"bar", "other", "mobile"}

const lostAndFound = "other"

type Bookmark struct {
	Title  string `json:"title"`
	URL    string `json:"url,omitempty"`
	Parent string `json:"parent"`
}

func (s *State) readBookmarks(records map[string]Record) map[string]Bookmark {
	bookmarks := map[string]Bookmark{}
	for id, record := range records {
		var bookmark Bookmark
		if record.live() && !slices.Contains(Roots, id) && json.Unmarshal(record.Value, &bookmark) == nil {
			bookmarks[id] = bookmark
		}
	}
	return bookmarks
}

func reachable(id string, bookmarks map[string]Bookmark) bool {
	for range len(bookmarks) + 1 {
		parent := bookmarks[id].Parent
		if slices.Contains(Roots, parent) {
			return true
		}
		folder, known := bookmarks[parent]
		if !known || folder.URL != "" {
			return false
		}
		id = parent
	}
	return false
}

func settle(bookmarks map[string]Bookmark) {
	ids := make([]string, 0, len(bookmarks))
	for id := range bookmarks {
		ids = append(ids, id)
	}
	slices.Sort(ids)
	for _, id := range ids {
		if !reachable(id, bookmarks) {
			bookmark := bookmarks[id]
			bookmark.Parent = lostAndFound
			bookmarks[id] = bookmark
		}
	}
}

func (s *State) bookmarkView() (map[string]json.RawMessage, map[string]json.RawMessage) {
	records := s.Records[Bookmarks]
	bookmarks := s.readBookmarks(records)
	settle(bookmarks)
	children := map[string][]string{}
	view := map[string]json.RawMessage{}
	for id, bookmark := range bookmarks {
		children[bookmark.Parent] = append(children[bookmark.Parent], id)
		encoded, _ := json.Marshal(bookmark)
		view[id] = tidy(encoded)
	}
	order := map[string]json.RawMessage{}
	for parent, ids := range children {
		encoded, _ := json.Marshal(arrange(ids, s.readOrder(s.Records[Order], parent), records))
		order[parent] = encoded
	}
	return view, order
}

func (s *State) readOrder(records map[string]Record, parent string) []string {
	var order []string
	if record := records[parent]; record.live() {
		_ = json.Unmarshal(record.Value, &order)
	}
	return order
}

func arrange(ids, wanted []string, records map[string]Record) []string {
	place := make(map[string]int, len(wanted))
	for i, id := range wanted {
		if _, twice := place[id]; !twice {
			place[id] = i
		}
	}
	at := func(id string) int {
		if i, known := place[id]; known {
			return i
		}
		return len(wanted)
	}
	slices.SortFunc(ids, func(a, b string) int {
		return cmp.Or(cmp.Compare(at(a), at(b)), cmp.Compare(records[a].Time, records[b].Time), cmp.Compare(a, b))
	})
	return ids
}

func (s *State) matchBookmarks(incoming Records) {
	mine := s.readBookmarks(s.Records[Bookmarks])
	theirs := s.readBookmarks(incoming[Bookmarks])
	renamed := map[string]string{}
	var match func(myParent, theirParent string)
	match = func(myParent, theirParent string) {
		available := map[Bookmark][]string{}
		for id, bookmark := range theirs {
			if bookmark.Parent == theirParent {
				key := Bookmark{Title: bookmark.Title, URL: bookmark.URL}
				available[key] = append(available[key], id)
			}
		}
		for _, ids := range available {
			slices.Sort(ids)
		}
		var ids []string
		for id, bookmark := range mine {
			if bookmark.Parent == myParent {
				ids = append(ids, id)
			}
		}
		slices.Sort(ids)
		for _, id := range ids {
			key := Bookmark{Title: mine[id].Title, URL: mine[id].URL}
			if len(available[key]) == 0 {
				continue
			}
			twin := available[key][0]
			available[key] = available[key][1:]
			if twin != id {
				renamed[id] = twin
			}
			if key.URL == "" {
				match(id, twin)
			}
		}
	}
	for _, root := range Roots {
		match(root, root)
	}
	s.rename(renamed, mine)
	s.joinOrders(renamed, incoming[Order])
}

func (s *State) rename(renamed map[string]string, mine map[string]Bookmark) {
	for id, bookmark := range mine {
		if _, gone := renamed[id]; gone {
			delete(s.Records[Bookmarks], id)
			continue
		}
		if twin, moved := renamed[bookmark.Parent]; moved {
			bookmark.Parent = twin
			encoded, _ := json.Marshal(bookmark)
			record := s.Records[Bookmarks][id]
			record.Value = tidy(encoded)
			s.Records[Bookmarks][id] = record
		}
	}
}

func (s *State) joinOrders(renamed map[string]string, theirs map[string]Record) {
	newName := func(id string) string {
		if twin, moved := renamed[id]; moved {
			return twin
		}
		return id
	}
	mine := s.Records[Order]
	delete(s.Records, Order)
	for oldParent := range mine {
		parent := newName(oldParent)
		joined := s.readOrder(theirs, parent)
		for _, id := range s.readOrder(mine, oldParent) {
			if id = newName(id); !slices.Contains(joined, id) {
				joined = append(joined, id)
			}
		}
		encoded, _ := json.Marshal(joined)
		at := max(mine[oldParent].Time, theirs[parent].Time) + 1
		s.Clock = max(s.Clock, at)
		s.put(Order, parent, encoded, at)
	}
}
