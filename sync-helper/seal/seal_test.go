package seal

import (
	"bytes"
	"strings"
	"testing"
)

func keys(t *testing.T, secret string) *Keys {
	t.Helper()
	made, err := NewKeys([]byte(secret))
	if err != nil {
		t.Fatal(err)
	}
	return made
}

func TestOnlyTheSameCodeOpensIt(t *testing.T) {
	mine, other := keys(t, "one"), keys(t, "two")
	sealed, err := mine.Seal("shared", map[string]string{"title": "my private page"})
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(sealed, []byte("private")) {
		t.Fatal("the text is readable")
	}
	var opened map[string]string
	if err := mine.Open("shared", sealed, &opened); err != nil || opened["title"] != "my private page" {
		t.Fatalf("got %v %v", opened, err)
	}
	if other.Open("shared", sealed, &opened) == nil || mine.Open("store", sealed, &opened) == nil {
		t.Fatal("opened with the wrong code or for the wrong use")
	}
	for i := range sealed {
		broken := bytes.Clone(sealed)
		broken[i] ^= 1
		if mine.Open("shared", broken, &opened) == nil {
			t.Fatalf("a change at byte %d was not noticed", i)
		}
	}
	if mine.Open("shared", nil, &opened) == nil || mine.Open("shared", sealed[:20], &opened) == nil {
		t.Fatal("a cut file was accepted")
	}
}

func TestSizesDoNotTellMuch(t *testing.T) {
	k := keys(t, "one")
	small, _ := k.Seal("shared", "a")
	larger, _ := k.Seal("shared", strings.Repeat("abc", 100))
	if len(small) != len(larger) {
		t.Fatalf("%d and %d bytes", len(small), len(larger))
	}
	again, _ := k.Seal("shared", "a")
	if bytes.Equal(small, again) {
		t.Fatal("the same text is sealed the same way twice")
	}
}
