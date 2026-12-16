package link

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/hkdf"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"io"
	"net"
	"slices"
	"time"

	"github.com/RL-realhyper/kite/sync-helper/seal"
)

const (
	talkTime  = 30 * time.Second
	chunkSize = 64 << 10
	keySize   = 32
)

var ErrStranger = errors.New("the other side does not know the code")

type channel struct {
	stream   net.Conn
	out, in  cipher.AEAD
	sent, at uint64
}

func cipherFor(key []byte) (cipher.AEAD, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCM(block)
}

func openChannel(stream net.Conn, shared []byte, caller bool) (*channel, error) {
	own, err := ecdh.X25519().GenerateKey(rand.Reader)
	if err != nil {
		return nil, err
	}
	if _, err := stream.Write(own.PublicKey().Bytes()); err != nil {
		return nil, err
	}
	received := make([]byte, keySize)
	if _, err := io.ReadFull(stream, received); err != nil {
		return nil, err
	}
	other, err := ecdh.X25519().NewPublicKey(received)
	if err != nil {
		return nil, ErrStranger
	}
	agreed, err := own.ECDH(other)
	if err != nil {
		return nil, ErrStranger
	}
	callerKey, answererKey := own.PublicKey().Bytes(), received
	if !caller {
		callerKey, answererKey = answererKey, callerKey
	}
	keys, err := hkdf.Key(sha256.New, slices.Concat(agreed, shared), slices.Concat(callerKey, answererKey), "kite-sync-link/1", 2*keySize)
	if err != nil {
		return nil, err
	}
	fromCaller, err := cipherFor(keys[:keySize])
	if err != nil {
		return nil, err
	}
	fromAnswerer, err := cipherFor(keys[keySize:])
	if err != nil {
		return nil, err
	}
	c := &channel{stream: stream, out: fromCaller, in: fromAnswerer}
	if !caller {
		c.out, c.in = fromAnswerer, fromCaller
	}
	return c, c.greet(caller)
}

func (c *channel) greet(caller bool) error {
	if caller {
		if err := c.send([]byte("kite")); err != nil {
			return err
		}
	}
	hello, err := c.receive()
	if err != nil || string(hello) != "kite" {
		return ErrStranger
	}
	if !caller {
		return c.send([]byte("kite"))
	}
	return nil
}

func nonce(count uint64) []byte {
	value := make([]byte, 12)
	binary.BigEndian.PutUint64(value[4:], count)
	return value
}

func (c *channel) send(data []byte) error {
	frame := make([]byte, 4, 4+len(data)+c.out.Overhead())
	binary.BigEndian.PutUint32(frame, uint32(len(data)+c.out.Overhead()))
	frame = c.out.Seal(frame, nonce(c.sent), data, nil)
	c.sent++
	_, err := c.stream.Write(frame)
	return err
}

func (c *channel) receive() ([]byte, error) {
	var head [4]byte
	if _, err := io.ReadFull(c.stream, head[:]); err != nil {
		return nil, err
	}
	size := binary.BigEndian.Uint32(head[:])
	if size > chunkSize+uint32(c.in.Overhead()) {
		return nil, ErrStranger
	}
	frame := make([]byte, size)
	if _, err := io.ReadFull(c.stream, frame); err != nil {
		return nil, err
	}
	data, err := c.in.Open(nil, nonce(c.at), frame, nil)
	if err != nil {
		return nil, ErrStranger
	}
	c.at++
	return data, nil
}

func (c *channel) sendAll(data []byte) error {
	if err := c.send(binary.BigEndian.AppendUint32(nil, uint32(len(data)))); err != nil {
		return err
	}
	for chunk := range slices.Chunk(data, chunkSize) {
		if err := c.send(chunk); err != nil {
			return err
		}
	}
	return nil
}

func (c *channel) receiveAll() ([]byte, error) {
	head, err := c.receive()
	if err != nil || len(head) != 4 {
		return nil, ErrStranger
	}
	size := int(binary.BigEndian.Uint32(head))
	if size > seal.MaxSize {
		return nil, ErrStranger
	}
	var data []byte
	for len(data) < size {
		chunk, err := c.receive()
		if err != nil {
			return nil, err
		}
		if len(chunk) == 0 {
			return nil, ErrStranger
		}
		data = append(data, chunk...)
	}
	return data, nil
}

func Swap(stream net.Conn, shared []byte, caller bool, own func() ([]byte, error)) ([]byte, error) {
	defer stream.Close()
	if err := stream.SetDeadline(time.Now().Add(talkTime)); err != nil {
		return nil, err
	}
	c, err := openChannel(stream, shared, caller)
	if err != nil {
		return nil, err
	}
	mine, err := own()
	if err != nil {
		return nil, err
	}
	if caller {
		if err := c.sendAll(mine); err != nil {
			return nil, err
		}
		return c.receiveAll()
	}
	theirs, err := c.receiveAll()
	if err != nil {
		return nil, err
	}
	return theirs, c.sendAll(mine)
}
