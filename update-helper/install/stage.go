package install

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/RL-realhyper/kite/update-helper/release"
)

var (
	ErrFile     = errors.New("bad_file")
	ErrPlace    = errors.New("cannot_install_here")
	ErrPassword = errors.New("not_allowed")
)

const planName = "plan.json"

const relaunchName = "relaunch"

type Plan struct {
	Kind    string `json:"kind"`
	Target  string `json:"target"`
	Program string `json:"program"`
	File    string `json:"file"`
	Browser int    `json:"browser"`
}

func root() (string, error) {
	cache, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	folder := filepath.Join(cache, "kite-update")
	return folder, os.MkdirAll(folder, 0o700)
}

func clean(folder string, age time.Duration) {
	entries, _ := os.ReadDir(folder)
	for _, entry := range entries {
		if info, err := entry.Info(); err == nil && time.Since(info.ModTime()) > age {
			_ = os.RemoveAll(filepath.Join(folder, entry.Name()))
		}
	}
}

func measure(target io.Writer, source io.Reader, want release.File) error {
	sum := sha256.New()
	size, err := io.Copy(io.MultiWriter(target, sum), io.LimitReader(source, want.Size+1))
	if err != nil {
		return err
	}
	if size != want.Size || !strings.EqualFold(hex.EncodeToString(sum.Sum(nil)), want.SHA256) {
		return ErrFile
	}
	return nil
}

func checkFile(path string, want release.File) error {
	source, err := os.Open(path)
	if err != nil {
		return ErrFile
	}
	defer source.Close()
	return measure(io.Discard, source, want)
}

func copyChecked(from, to string, want release.File) error {
	source, err := os.Open(from)
	if err != nil {
		return ErrFile
	}
	defer source.Close()
	target, err := os.OpenFile(to, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o700)
	if err != nil {
		return err
	}
	err = measure(target, source, want)
	if closed := target.Close(); err == nil {
		err = closed
	}
	return err
}

func copyFile(from, to string) error {
	source, err := os.Open(from)
	if err != nil {
		return err
	}
	defer source.Close()
	target, err := os.OpenFile(to, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o700)
	if err != nil {
		return err
	}
	_, err = io.Copy(target, source)
	if closed := target.Close(); err == nil {
		err = closed
	}
	return err
}

func token() string {
	text := make([]byte, 8)
	_, _ = rand.Read(text)
	return hex.EncodeToString(text)
}

func Stage(place Place, file release.File, downloaded string, browser int) (string, error) {
	if place.Kind != file.Kind || (!place.Automatic && !place.Password) {
		return "", ErrPlace
	}
	if place.Kind == "apk" {
		return downloaded, checkFile(downloaded, file)
	}
	base, err := root()
	if err != nil {
		return "", err
	}
	clean(base, 24*time.Hour)
	id := token()
	folder := filepath.Join(base, id)
	if err := os.Mkdir(folder, 0o700); err != nil {
		return "", err
	}
	plan := Plan{Kind: place.Kind, Target: place.Target, Program: place.Program, File: filepath.Join(folder, file.Name), Browser: browser}
	if err := prepare(&plan, file, downloaded, id); err != nil {
		_ = os.RemoveAll(folder)
		return "", err
	}
	text, err := json.Marshal(plan)
	if err == nil {
		err = os.WriteFile(filepath.Join(folder, planName), text, 0o600)
	}
	if err != nil {
		return "", err
	}
	if place.Password {
		return id, nil
	}
	return id, startWaiting(folder)
}

func prepare(plan *Plan, file release.File, downloaded, id string) error {
	if err := copyChecked(downloaded, plan.File, file); err != nil {
		return err
	}
	switch plan.Kind {
	case "appimage":
		beside := filepath.Join(filepath.Dir(plan.Target), "."+filepath.Base(plan.Target)+"."+id)
		if err := os.Rename(plan.File, beside); err != nil {
			if err := copyFile(plan.File, beside); err != nil {
				_ = os.Remove(beside)
				return ErrPlace
			}
			_ = os.Remove(plan.File)
		}
		plan.File = beside
	case "dmg":
		beside := filepath.Join(filepath.Dir(plan.Target), "."+id+".app")
		if err := unpackImage(plan.File, beside, plan.Target); err != nil {
			_ = os.RemoveAll(beside)
			return err
		}
		_ = os.Remove(plan.File)
		plan.File = beside
	}
	return nil
}

func startWaiting(folder string) error {
	self, err := os.Executable()
	if err != nil {
		return err
	}
	name := "kite-update"
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	copied := filepath.Join(folder, name)
	if err := copyFile(self, copied); err != nil {
		return err
	}
	return startAlone(copied, "apply", folder)
}

func folderFor(id string) (string, error) {
	if len(id) != 16 || strings.Trim(id, "0123456789abcdef") != "" {
		return "", ErrPlace
	}
	base, err := root()
	return filepath.Join(base, id), err
}

func Relaunch(id string) error {
	folder, err := folderFor(id)
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(folder, relaunchName), nil, 0o600)
}

func readPlan(folder string) (Plan, error) {
	var plan Plan
	text, err := os.ReadFile(filepath.Join(folder, planName))
	if err != nil {
		return plan, err
	}
	return plan, json.Unmarshal(text, &plan)
}

func hasNewerPlan(folder string) bool {
	own, err := os.Stat(filepath.Join(folder, planName))
	if err != nil {
		return false
	}
	plans, _ := filepath.Glob(filepath.Join(filepath.Dir(folder), "*", planName))
	for _, path := range plans {
		if other, err := os.Stat(path); err == nil && other.ModTime().After(own.ModTime()) {
			return true
		}
	}
	return false
}

func Apply(folder string) error {
	plan, err := readPlan(folder)
	if err != nil {
		return err
	}
	waitFor(plan.Browser)
	if hasNewerPlan(folder) {
		_ = os.RemoveAll(plan.File)
		return os.Remove(filepath.Join(folder, planName))
	}
	_, asked := os.Stat(filepath.Join(folder, relaunchName))
	err = swap(plan)
	if asked == nil {
		_ = open(plan)
	}
	if runtime.GOOS != "windows" {
		_ = os.RemoveAll(folder)
	} else {
		_ = os.Remove(plan.File)
	}
	return err
}

func swap(plan Plan) error {
	switch plan.Kind {
	case "setup":
		return runQuietly(plan.File, "--do-not-launch-chrome")
	case "appimage":
		return os.Rename(plan.File, plan.Target)
	case "dmg":
		old := plan.File + ".old"
		if err := os.Rename(plan.Target, old); err != nil {
			_ = os.RemoveAll(plan.File)
			return err
		}
		if err := os.Rename(plan.File, plan.Target); err != nil {
			_ = os.Rename(old, plan.Target)
			return err
		}
		return os.RemoveAll(old)
	}
	return ErrPlace
}

func WithPassword(id string) error {
	folder, err := folderFor(id)
	if err != nil {
		return err
	}
	plan, err := readPlan(folder)
	if err != nil {
		return err
	}
	commands := map[string][]string{
		"deb": {"apt-get", "install", "-y", "--reinstall", plan.File},
		"rpm": {"rpm", "-U", "--replacepkgs", plan.File},
	}
	command, known := commands[plan.Kind]
	if !known {
		return ErrPlace
	}
	if err := runQuietly("pkexec", command...); err != nil {
		return ErrPassword
	}
	_ = os.RemoveAll(folder)
	return nil
}
