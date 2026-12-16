package code

import (
	"bytes"
	"slices"
	"strings"
	"testing"
)

func TestWordListIsSortedAndComplete(t *testing.T) {
	if len(words) != 2048 || !slices.IsSorted(words) {
		t.Fatalf("%d words, sorted %t", len(words), slices.IsSorted(words))
	}
}

func TestKnownCode(t *testing.T) {
	want := strings.Repeat("abandon ", 11) + "about"
	if got := encode(make([]byte, secretSize)); got != want {
		t.Fatalf("got %s", got)
	}
	last := encode(bytes.Repeat([]byte{0xff}, secretSize))
	if last != strings.Repeat("zoo ", 11)+"wrong" {
		t.Fatalf("got %s", last)
	}
}

func TestCodesReadBack(t *testing.T) {
	for range 500 {
		text, err := New()
		if err != nil {
			t.Fatal(err)
		}
		secret, err := Secret("  " + strings.ToUpper(strings.ReplaceAll(text, " ", "\n ")))
		if err != nil || encode(secret) != text {
			t.Fatalf("a fresh code did not read back: %v", err)
		}
	}
}

func TestTypingMistakesAreNoticed(t *testing.T) {
	text := encode(make([]byte, secretSize))
	for _, wrong := range []string{"", "abandon", text + " about", strings.Repeat("abandon ", 12), strings.Replace(text, "about", "kites", 1)} {
		if _, err := Secret(wrong); err != ErrWrong {
			t.Errorf("%q was accepted", wrong)
		}
	}
}
