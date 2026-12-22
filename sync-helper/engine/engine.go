package engine

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net"
	"net/netip"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/RL-realhyper/kite/sync-helper/code"
	"github.com/RL-realhyper/kite/sync-helper/link"
	"github.com/RL-realhyper/kite/sync-helper/seal"
	"github.com/RL-realhyper/kite/sync-helper/state"
)

const (
	folderName = "Kite Sync"
	extension  = ".kitesync"
	mostTabs   = 200

	longestWait = 300 * time.Millisecond
)

var (
	ErrCode   = errors.New("wrong_code")
	ErrFolder = errors.New("folder_problem")
	ErrStore  = errors.New("store_problem")
	ErrOff    = errors.New("not_started")
)

type Options struct {
	FolderEvery time.Duration
	CallEvery   time.Duration
	Emit        func(Event)
}

type Setup struct {
	Code   string `json:"code"`
	Device string `json:"device"`
	Name   string `json:"name"`
	System string `json:"system"`
	Joined bool   `json:"joined"`
	Store  string `json:"store"`
	Folder string `json:"folder"`
	Nearby bool   `json:"nearby"`
}

type Tab struct {
	Title string `json:"title"`
	URL   string `json:"url"`
}

type Device struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	System string `json:"system"`
	Seen   int64  `json:"seen"`
	Self   bool   `json:"self,omitempty"`
	Tabs   []Tab  `json:"tabs,omitempty"`
}

type Event struct {
	Changes state.Contents `json:"changes,omitempty"`
	Devices []Device       `json:"devices,omitempty"`
	Synced  int64          `json:"synced,omitempty"`
	Waiting bool           `json:"waiting,omitempty"`
	Problem *string        `json:"problem,omitempty"`
}

type Engine struct {
	options Options

	mu      sync.Mutex
	keys    *seal.Keys
	state   *state.State
	setup   Setup
	sender  [8]byte
	version [8]byte
	seen    map[string][32]byte
	synced  int64
	problem string
	ready   bool
	unsent  bool
	port    uint16
	busy    map[[8]byte]bool
	stop    context.CancelFunc
	done    sync.WaitGroup
}

func New(options Options) *Engine {
	if options.FolderEvery == 0 {
		options.FolderEvery = 10 * time.Second
	}
	if options.CallEvery == 0 {
		options.CallEvery = 15 * time.Second
	}
	return &Engine{options: options}
}

func (e *Engine) Start(setup Setup) error {
	secret, err := code.Secret(setup.Code)
	if err != nil || setup.Device == "" {
		return ErrCode
	}
	keys, err := seal.NewKeys(secret)
	if err != nil {
		return ErrCode
	}
	e.Stop()
	saved, err := load(keys, setup)
	if err != nil {
		return err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	if _, err := rand.Read(e.sender[:]); err != nil {
		return ErrStore
	}
	e.keys, e.state, e.setup = keys, saved, setup
	e.seen, e.busy = map[string][32]byte{}, map[[8]byte]bool{}
	e.synced, e.problem, e.ready, e.unsent = 0, "", false, false
	e.state.Forget(time.Now())
	e.introduce()
	if err := e.changed(); err != nil {
		e.state = nil
		return err
	}
	ctx, cancel := context.WithCancel(context.Background())
	e.stop = cancel
	if setup.Nearby {
		e.startNearby(ctx)
	}
	e.done.Add(1)
	go e.watchFolder(ctx)
	e.report()
	return nil
}

func load(keys *seal.Keys, setup Setup) (*state.State, error) {
	saved := state.New(setup.Device, setup.Joined)
	sealed, err := os.ReadFile(setup.Store)
	if errors.Is(err, os.ErrNotExist) {
		return saved, nil
	}
	if err != nil {
		return nil, ErrStore
	}
	if keys.Open("store", sealed, saved) != nil || saved.Device != setup.Device {
		return state.New(setup.Device, setup.Joined), nil
	}
	return saved, nil
}

func (e *Engine) introduce() {
	e.state.Set(state.Devices, e.setup.Device, map[string]any{
		"name": e.setup.Name, "system": e.setup.System, "day": time.Now().Unix() / 86400,
	}, time.Now())
}

func (e *Engine) Stop() {
	e.mu.Lock()
	stop := e.stop
	e.stop, e.state = nil, nil
	e.mu.Unlock()
	if stop != nil {
		stop()
		e.done.Wait()
	}
}

func (e *Engine) Snapshot(contents state.Contents) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.state == nil {
		return ErrOff
	}
	e.ready = true
	if e.state.Observe(contents, time.Now()) {
		if err := e.changed(); err != nil {
			return err
		}
	} else if err := e.save(); err != nil {
		return err
	}
	e.sendChanges()
	return nil
}

func (e *Engine) OpenTabs(tabs []Tab) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.state == nil {
		return ErrOff
	}
	tabs = slices.DeleteFunc(tabs, func(tab Tab) bool { return !strings.HasPrefix(tab.URL, "http") })
	if len(tabs) > mostTabs {
		tabs = tabs[:mostTabs]
	}
	var value any
	if len(tabs) > 0 {
		value = tabs
	}
	if !e.state.Set(state.Tabs, e.setup.Device, value, time.Now()) {
		return nil
	}
	return e.changed()
}

func (e *Engine) Leave() error {
	e.mu.Lock()
	if e.state == nil {
		e.mu.Unlock()
		return ErrOff
	}
	e.state.Set(state.Tabs, e.setup.Device, nil, time.Now())
	e.state.Set(state.Devices, e.setup.Device, nil, time.Now())
	err := e.publish()
	store := e.setup.Store
	e.mu.Unlock()
	e.Stop()
	if removed := os.Remove(store); removed != nil && !errors.Is(removed, os.ErrNotExist) {
		return ErrStore
	}
	return err
}

func (e *Engine) changed() error {
	if err := e.save(); err != nil {
		return err
	}
	e.updateVersion()
	if e.unsent = e.publish() != nil; e.unsent {
		e.setProblem(ErrFolder.Error())
	}
	if e.port != 0 {
		go link.Announce(e.keys.Tag, e.sender, e.version, e.port)
	}
	return nil
}

func (e *Engine) updateVersion() {
	encoded, _ := json.Marshal(e.state.Records)
	sum := sha256.Sum256(encoded)
	copy(e.version[:], sum[:])
}

func replaceFile(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	temporary, err := os.CreateTemp(filepath.Dir(path), ".kite-*.part")
	if err != nil {
		return err
	}
	defer os.Remove(temporary.Name())
	_, err = temporary.Write(data)
	if err == nil {
		err = temporary.Sync()
	}
	if closed := temporary.Close(); err == nil {
		err = closed
	}
	if err != nil {
		return err
	}
	for wait := 20 * time.Millisecond; ; wait *= 2 {
		err = os.Rename(temporary.Name(), path)
		if err == nil || wait > longestWait {
			return err
		}
		time.Sleep(wait)
	}
}

func (e *Engine) save() error {
	sealed, err := e.keys.Seal("store", e.state)
	if err != nil || replaceFile(e.setup.Store, sealed) != nil {
		return ErrStore
	}
	return nil
}

func (e *Engine) ownFile() string { return e.keys.Name("device:"+e.setup.Device) + extension }

func (e *Engine) publish() error {
	if e.setup.Folder == "" || !e.state.Joined {
		return nil
	}
	if details, err := os.Stat(e.setup.Folder); err != nil || !details.IsDir() {
		return ErrFolder
	}
	sealed, err := e.keys.Seal("shared", e.state.Records)
	if err != nil {
		return err
	}
	return replaceFile(filepath.Join(e.setup.Folder, folderName, e.ownFile()), sealed)
}

func (e *Engine) watchFolder(ctx context.Context) {
	defer e.done.Done()
	tick := time.NewTicker(e.options.FolderEvery)
	defer tick.Stop()
	for {
		e.readFolder()
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}

func (e *Engine) readFolder() {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.state == nil || !e.ready || e.setup.Folder == "" {
		return
	}
	folder := filepath.Join(e.setup.Folder, folderName)
	files, err := os.ReadDir(folder)
	if err != nil {
		if e.publish() != nil {
			e.setProblem(ErrFolder.Error())
		}
		return
	}
	found := false
	for _, file := range files {
		found = found || file.Name() == e.ownFile()
		if file.IsDir() || filepath.Ext(file.Name()) != extension || file.Name() == e.ownFile() {
			continue
		}
		details, err := file.Info()
		if err != nil || details.Size() > seal.MaxSize {
			continue
		}
		sealed, err := os.ReadFile(filepath.Join(folder, file.Name()))
		sum := sha256.Sum256(sealed)
		if err != nil || e.seen[file.Name()] == sum {
			continue
		}
		e.seen[file.Name()] = sum
		var records state.Records
		if e.keys.Open("shared", sealed, &records) != nil {
			continue
		}
		e.receive(records)
	}
	if !found || e.unsent {
		if e.unsent = e.publish() != nil; e.unsent {
			e.setProblem(ErrFolder.Error())
			return
		}
	}
	e.setProblem("")
}

func (e *Engine) receive(records state.Records) {
	if len(records) == 0 {
		return
	}
	e.synced = time.Now().Unix()
	waiting := !e.state.Joined
	if !e.state.Merge(records, time.Now()) && !waiting {
		e.report()
		return
	}
	if err := e.changed(); err != nil {
		e.setProblem(err.Error())
		return
	}
	e.sendChanges()
	e.report()
}

func (e *Engine) setProblem(problem string) {
	if e.problem != problem {
		e.problem = problem
		e.report()
	}
}

func (e *Engine) sendChanges() {
	if changes := e.state.Changes(); len(changes) > 0 {
		e.emit(Event{Changes: changes})
	}
}

func (e *Engine) emit(event Event) {
	if e.options.Emit != nil {
		e.options.Emit(event)
	}
}

func (e *Engine) report() {
	tabs := e.state.Live(state.Tabs)
	var devices []Device
	for id, record := range e.state.Live(state.Devices) {
		device := Device{ID: id, Self: id == e.setup.Device}
		if json.Unmarshal(record, &device) != nil {
			continue
		}
		device.ID, device.Self = id, id == e.setup.Device
		device.Seen = max(e.state.Records[state.Devices][id].Time, e.state.Records[state.Tabs][id].Time) / 1000
		if !device.Self {
			_ = json.Unmarshal(tabs[id], &device.Tabs)
		}
		devices = append(devices, device)
	}
	slices.SortFunc(devices, func(a, b Device) int { return strings.Compare(a.ID, b.ID) })
	problem := e.problem
	e.emit(Event{Devices: devices, Synced: e.synced, Waiting: !e.state.Joined, Problem: &problem})
}

func (e *Engine) startNearby(ctx context.Context) {
	listener, err := net.Listen("tcp4", ":0")
	if err != nil {
		e.problem = "network_problem"
		return
	}
	e.port = uint16(listener.Addr().(*net.TCPAddr).Port)
	here := link.Here()
	silence := link.Listen(e.keys.Tag, e.heard)
	limit := make(chan struct{}, 4)
	e.done.Add(2)
	go func() {
		defer e.done.Done()
		for {
			stream, err := listener.Accept()
			if err != nil {
				return
			}
			caller, err := netip.ParseAddrPort(stream.RemoteAddr().String())
			if err != nil || !link.Nearby(caller.Addr()) {
				stream.Close()
				continue
			}
			select {
			case limit <- struct{}{}:
				go func() {
					defer func() { <-limit }()
					e.swap(stream, false)
				}()
			default:
				stream.Close()
			}
		}
	}()
	go func() {
		defer e.done.Done()
		tick := time.NewTicker(e.options.CallEvery)
		defer tick.Stop()
		for {
			e.mu.Lock()
			keys, sender, version, port := e.keys, e.sender, e.version, e.port
			e.mu.Unlock()
			if now := link.Here(); now != here {
				here = now
				silence()
				silence = link.Listen(keys.Tag, e.heard)
			}
			link.Announce(keys.Tag, sender, version, port)
			select {
			case <-ctx.Done():
				silence()
				listener.Close()
				e.mu.Lock()
				e.port = 0
				e.mu.Unlock()
				return
			case <-tick.C:
			}
		}
	}()
}

func (e *Engine) heard(call link.Call) {
	e.mu.Lock()
	if e.state == nil || !e.ready || call.Sender == e.sender || bytes.Equal(call.Version[:], e.version[:]) || e.busy[call.Sender] {
		e.mu.Unlock()
		return
	}
	e.busy[call.Sender] = true
	e.mu.Unlock()
	go func() {
		e.Visit(call.From)
		e.mu.Lock()
		delete(e.busy, call.Sender)
		e.mu.Unlock()
	}()
}

func (e *Engine) waiting() bool {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.state != nil && !e.state.Joined
}

func (e *Engine) Visit(address netip.AddrPort) bool {
	waited := e.waiting()
	if !e.visitOnce(address) {
		return false
	}
	return !waited || e.waiting() || e.visitOnce(address)
}

func (e *Engine) visitOnce(address netip.AddrPort) bool {
	stream, err := net.DialTimeout("tcp", address.String(), 5*time.Second)
	if err != nil {
		return false
	}
	return e.swap(stream, true)
}

func (e *Engine) swap(stream net.Conn, caller bool) bool {
	e.mu.Lock()
	if e.state == nil || !e.ready {
		e.mu.Unlock()
		stream.Close()
		return false
	}
	keys := e.keys
	e.mu.Unlock()
	received, err := link.Swap(stream, keys.Link, caller, func() ([]byte, error) {
		e.mu.Lock()
		defer e.mu.Unlock()
		if e.state == nil {
			return nil, ErrOff
		}
		if !e.state.Joined {
			return seal.Pack(state.Records{})
		}
		return seal.Pack(e.state.Records)
	})
	if err != nil {
		return false
	}
	var records state.Records
	if seal.Unpack(received, &records) != nil {
		return false
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.state == nil || e.keys != keys {
		return false
	}
	e.receive(records)
	return true
}

func NewDeviceID() (string, error) {
	id := make([]byte, 8)
	if _, err := rand.Read(id); err != nil {
		return "", err
	}
	return hex.EncodeToString(id), nil
}
