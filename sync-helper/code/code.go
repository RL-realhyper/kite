package code

import (
	"crypto/rand"
	"crypto/sha256"
	_ "embed"
	"errors"
	"slices"
	"strings"
)

const (
	Words       = 12
	bitsPerWord = 11
	secretSize  = 16
)

//go:embed words.txt
var wordFile string

var words = strings.Fields(wordFile)

var ErrWrong = errors.New("wrong code")

func New() (string, error) {
	secret := make([]byte, secretSize)
	if _, err := rand.Read(secret); err != nil {
		return "", err
	}
	return encode(secret), nil
}

func encode(secret []byte) string {
	check := sha256.Sum256(secret)
	data := append(slices.Clone(secret), check[0])
	chosen := make([]string, Words)
	for i := range chosen {
		index := 0
		for bit := i * bitsPerWord; bit < (i+1)*bitsPerWord; bit++ {
			index = index<<1 | int(data[bit/8]>>(7-bit%8)&1)
		}
		chosen[i] = words[index]
	}
	return strings.Join(chosen, " ")
}

func Secret(text string) ([]byte, error) {
	typed := strings.Fields(strings.ToLower(text))
	if len(typed) != Words {
		return nil, ErrWrong
	}
	data := make([]byte, secretSize+1)
	for i, word := range typed {
		index, found := slices.BinarySearch(words, word)
		if !found {
			return nil, ErrWrong
		}
		for bit := range bitsPerWord {
			if index>>(bitsPerWord-1-bit)&1 == 1 {
				at := i*bitsPerWord + bit
				data[at/8] |= 1 << (7 - at%8)
			}
		}
	}
	secret := data[:secretSize]
	if encode(secret) != strings.Join(typed, " ") {
		return nil, ErrWrong
	}
	return secret, nil
}
