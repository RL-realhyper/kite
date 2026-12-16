package seal

import (
	"bytes"
	"compress/gzip"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
)

const (
	version = 1
	padding = 4096
	MaxSize = 64 << 20
)

var ErrUnreadable = errors.New("cannot be opened with this code")

type Keys struct {
	data     cipher.AEAD
	discover []byte
	Link     []byte
}

func NewKeys(secret []byte) (*Keys, error) {
	derive := func(use string) []byte {
		key, err := hkdf.Key(sha256.New, secret, []byte("kite-sync/1"), use, 32)
		if err != nil {
			panic(err)
		}
		return key
	}
	block, err := aes.NewCipher(derive("data"))
	if err != nil {
		return nil, err
	}
	data, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Keys{data: data, discover: derive("discover"), Link: derive("link")}, nil
}

func (k *Keys) Tag(use string) []byte {
	mac := hmac.New(sha256.New, k.discover)
	mac.Write([]byte(use))
	return mac.Sum(nil)[:16]
}

func (k *Keys) Name(use string) string { return hex.EncodeToString(k.Tag(use)) }

func (k *Keys) Seal(kind string, value any) ([]byte, error) {
	packed, err := Pack(value)
	if err != nil {
		return nil, err
	}
	sealed := make([]byte, 1+k.data.NonceSize(), 1+k.data.NonceSize()+len(packed)+k.data.Overhead())
	sealed[0] = version
	if _, err := rand.Read(sealed[1:]); err != nil {
		return nil, err
	}
	return k.data.Seal(sealed, sealed[1:], packed, label(kind)), nil
}

func (k *Keys) Open(kind string, sealed []byte, value any) error {
	head := 1 + k.data.NonceSize()
	if len(sealed) < head || sealed[0] != version {
		return ErrUnreadable
	}
	packed, err := k.data.Open(nil, sealed[1:head], sealed[head:], label(kind))
	if err != nil {
		return ErrUnreadable
	}
	return Unpack(packed, value)
}

func label(kind string) []byte { return []byte("kite-sync/1/" + kind) }

func Pack(value any) ([]byte, error) {
	var buffer bytes.Buffer
	buffer.Write(make([]byte, 4))
	zipped := gzip.NewWriter(&buffer)
	if err := json.NewEncoder(zipped).Encode(value); err != nil {
		return nil, err
	}
	if err := zipped.Close(); err != nil {
		return nil, err
	}
	packed := buffer.Bytes()
	binary.BigEndian.PutUint32(packed, uint32(len(packed)-4))
	if rest := len(packed) % padding; rest != 0 {
		packed = append(packed, make([]byte, padding-rest)...)
	}
	return packed, nil
}

func Unpack(packed []byte, value any) error {
	if len(packed) < 4 {
		return ErrUnreadable
	}
	size := binary.BigEndian.Uint32(packed)
	if uint64(size) > uint64(len(packed)-4) {
		return ErrUnreadable
	}
	zipped, err := gzip.NewReader(bytes.NewReader(packed[4 : 4+size]))
	if err != nil {
		return ErrUnreadable
	}
	plain, err := io.ReadAll(io.LimitReader(zipped, MaxSize+1))
	if err != nil || len(plain) > MaxSize {
		return ErrUnreadable
	}
	if json.Unmarshal(plain, value) != nil {
		return ErrUnreadable
	}
	return nil
}
