package state

import (
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"reflect"
	"slices"
	"testing"
	"time"
)

var start = time.UnixMilli(1_700_000_000_000)

type phone struct {
	*State
	contents Contents
	now      time.Time
}

func newPhone(name string, joined bool) *phone {
	p := &phone{State: New(name, joined), now: start, contents: Contents{Bookmarks: {}, Order: {}, Settings: {}}}
	return p
}

func encode(value any) json.RawMessage {
	data, _ := json.Marshal(value)
	return data
}

func (p *phone) add(id, parent, title, url string) {
	p.contents[Bookmarks][id] = encode(Bookmark{Title: title, URL: url, Parent: parent})
	p.contents[Order][parent] = encode(append(p.order(parent), id))
}

func (p *phone) order(parent string) []string {
	var ids []string
	_ = json.Unmarshal(p.contents[Order][parent], &ids)
	return ids
}

func (p *phone) remove(id string) {
	var bookmark Bookmark
	_ = json.Unmarshal(p.contents[Bookmarks][id], &bookmark)
	delete(p.contents[Bookmarks], id)
	left := slices.DeleteFunc(p.order(bookmark.Parent), func(other string) bool { return other == id })
	if len(left) == 0 {
		delete(p.contents[Order], bookmark.Parent)
		return
	}
	p.contents[Order][bookmark.Parent] = encode(left)
}

func (p *phone) look() {
	p.now = p.now.Add(time.Second)
	p.Observe(p.contents, p.now)
}

func (p *phone) apply() {
	for collection, items := range p.Changes() {
		for id, value := range items {
			if string(value) == "null" {
				delete(p.contents[collection], id)
			} else {
				p.contents[collection][id] = value
			}
		}
	}
	p.look()
	if left := p.Changes(); len(left) != 0 {
		panic(fmt.Sprintf("%s still has changes: %v", p.Device, left))
	}
}

func copied(records Records) Records {
	var twin Records
	_ = json.Unmarshal(encode(records), &twin)
	return twin
}

func meet(phones ...*phone) {
	for _, p := range phones {
		p.look()
	}
	for range 3 {
		for _, a := range phones {
			a.look()
			for _, b := range phones {
				if a != b {
					b.Merge(copied(a.Records), b.now)
					b.apply()
				}
			}
		}
	}
}

func sameContents(t *testing.T, phones ...*phone) {
	t.Helper()
	for _, other := range phones[1:] {
		for _, collection := range []string{Bookmarks, Order, Settings} {
			a, b := map[string]any{}, map[string]any{}
			_ = json.Unmarshal(encode(phones[0].contents[collection]), &a)
			_ = json.Unmarshal(encode(other.contents[collection]), &b)
			if !reflect.DeepEqual(a, b) {
				t.Fatalf("%s differs:\n%s %v\n%s %v", collection, phones[0].Device, a, other.Device, b)
			}
		}
	}
}

func TestChangesReachTheOtherDevice(t *testing.T) {
	a, b := newPhone("a", true), newPhone("b", false)
	a.add("1", "bar", "Kite", "https://kite.example/")
	a.contents[Settings]["theme"] = encode("twilight")
	b.contents[Settings]["theme"] = encode("day")
	meet(a, b)
	sameContents(t, a, b)
	if string(b.contents[Settings]["theme"]) != `"twilight"` {
		t.Fatal("joining should take the settings of the devices already there")
	}
	b.contents[Settings]["theme"] = encode("oled")
	b.add("2", "bar", "Cloud", "https://cloud.example/")
	meet(a, b)
	sameContents(t, a, b)
	if len(a.order("bar")) != 2 || string(a.contents[Settings]["theme"]) != `"oled"` {
		t.Fatal("the change did not come back")
	}
	a.remove("1")
	meet(a, b)
	sameContents(t, a, b)
	if len(b.contents[Bookmarks]) != 1 {
		t.Fatal("the deletion did not arrive")
	}
}

func TestJoiningNeverDeletesOrDoublesBookmarks(t *testing.T) {
	a, b := newPhone("a", true), newPhone("b", false)
	a.add("a-news", "bar", "News", "")
	a.add("a1", "a-news", "Paper", "https://paper.example/")
	a.add("a2", "bar", "Mail", "https://mail.example/")
	b.add("b-news", "bar", "News", "")
	b.add("b1", "b-news", "Paper", "https://paper.example/")
	b.add("b2", "b-news", "Radio", "https://radio.example/")
	b.add("b3", "other", "Shop", "https://shop.example/")
	meet(a, b)
	sameContents(t, a, b)
	if len(a.contents[Bookmarks]) != 5 {
		t.Fatalf("expected News, Paper, Mail, Radio and Shop, got %v", a.contents[Bookmarks])
	}
	if got := a.order("a-news"); !reflect.DeepEqual(got, []string{"a1", "b2"}) {
		t.Fatalf("the News folder holds %v", got)
	}
}

func TestEditsMadeWhileAnOldCopyWasShownAreKept(t *testing.T) {
	a, b := newPhone("a", true), newPhone("b", false)
	a.add("1", "bar", "One", "https://one.example/")
	meet(a, b)
	a.add("2", "bar", "Two", "https://two.example/")
	a.look()
	b.Merge(copied(a.Records), b.now)
	b.add("3", "bar", "Three", "https://three.example/")
	b.look()
	b.apply()
	meet(a, b)
	sameContents(t, a, b)
	if len(a.contents[Bookmarks]) != 3 {
		t.Fatalf("got %v", a.contents[Bookmarks])
	}
}

func TestFoldersMovedIntoEachOtherSurvive(t *testing.T) {
	a, b := newPhone("a", true), newPhone("b", false)
	a.add("x", "bar", "X", "")
	a.add("y", "bar", "Y", "")
	meet(a, b)
	a.remove("x")
	a.add("x", "y", "X", "")
	b.remove("y")
	b.add("y", "x", "Y", "")
	a.look()
	b.look()
	meet(a, b)
	sameContents(t, a, b)
	if len(a.contents[Bookmarks]) != 2 {
		t.Fatalf("a folder was lost: %v", a.contents[Bookmarks])
	}
}

func TestAFolderDeletedElsewhereDoesNotTakeNewBookmarksWithIt(t *testing.T) {
	a, b := newPhone("a", true), newPhone("b", false)
	a.add("f", "bar", "Folder", "")
	meet(a, b)
	a.remove("f")
	a.look()
	b.add("new", "f", "New", "https://new.example/")
	b.look()
	meet(a, b)
	sameContents(t, a, b)
	if !slices.Contains(a.order("other"), "new") {
		t.Fatalf("the new bookmark is gone: %v", a.contents)
	}
}

func TestACollectionThatIsOffIsLeftAlone(t *testing.T) {
	a, b := newPhone("a", true), newPhone("b", false)
	a.add("1", "bar", "One", "https://one.example/")
	delete(b.contents, Bookmarks)
	delete(b.contents, Order)
	b.look()
	a.look()
	b.Merge(copied(a.Records), b.now)
	if changes := b.Changes(); len(changes[Bookmarks]) != 0 {
		t.Fatalf("bookmarks arrived although they are off: %v", changes)
	}
	b.look()
	a.Merge(copied(b.Records), a.now)
	a.apply()
	if len(a.contents[Bookmarks]) != 1 {
		t.Fatal("turning bookmarks off on one device deleted them on the other")
	}
}

func TestOldDeletionsAreForgotten(t *testing.T) {
	a := newPhone("a", true)
	a.add("1", "bar", "One", "https://one.example/")
	a.look()
	a.remove("1")
	a.look()
	a.Forget(start.Add(forgetAfter / 2))
	if _, kept := a.Records[Bookmarks]["1"]; !kept {
		t.Fatal("a recent deletion was forgotten too early")
	}
	a.Forget(start.Add(2 * forgetAfter))
	if _, kept := a.Records[Bookmarks]["1"]; kept {
		t.Fatal("an old deletion is kept for ever")
	}
}

func TestRandomEditsAlwaysEndUpTheSame(t *testing.T) {
	for seed := range uint64(150) {
		random := rand.New(rand.NewPCG(seed, 7))
		phones := []*phone{newPhone("a", true), newPhone("b", false), newPhone("c", false)}
		for _, p := range phones {
			p.look()
		}
		for step := range 40 {
			p := phones[random.IntN(len(phones))]
			ids := make([]string, 0, len(p.contents[Bookmarks]))
			folders := slices.Clone(Roots)
			for id, raw := range p.contents[Bookmarks] {
				ids = append(ids, id)
				var bookmark Bookmark
				_ = json.Unmarshal(raw, &bookmark)
				if bookmark.URL == "" {
					folders = append(folders, id)
				}
			}
			slices.Sort(ids)
			slices.Sort(folders)
			name := fmt.Sprintf("%s%d", p.Device, step)
			switch action := random.IntN(6); {
			case action <= 1 || len(ids) == 0:
				p.add(name, folders[random.IntN(len(folders))], "t"+name, "https://"+name+".example/")
			case action == 2:
				p.add(name, folders[random.IntN(len(folders))], "t"+name, "")
			case action == 3:
				id := ids[random.IntN(len(ids))]
				if len(p.order(id)) == 0 {
					p.remove(id)
				}
			case action == 4:
				p.contents[Settings][fmt.Sprint(random.IntN(4))] = encode(step)
			default:
				other := phones[random.IntN(len(phones))]
				if other != p {
					p.look()
					other.Merge(copied(p.Records), other.now)
					other.apply()
				}
			}
			p.look()
		}
		meet(phones...)
		meet(phones...)
		sameContents(t, phones...)
	}
}
