package install

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

const (
	detachedProcess = 0x00000008
	newProcessGroup = 0x00000200
	noWindow        = 0x08000000
	mayWait         = 0x00100000
)

func startAlone(program string, arguments ...string) error {
	command := exec.Command(program, arguments...)
	command.Dir = filepath.Dir(program)
	command.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: detachedProcess | newProcessGroup}
	if err := command.Start(); err != nil {
		return err
	}
	return command.Process.Release()
}

func waitFor(process int) {
	handle, err := syscall.OpenProcess(mayWait, false, uint32(process))
	if err != nil {
		return
	}
	defer func() { _ = syscall.CloseHandle(handle) }()
	_, _ = syscall.WaitForSingleObject(handle, syscall.INFINITE)
}

func runQuietly(program string, arguments ...string) error {
	command := exec.Command(program, arguments...)
	command.Dir = os.TempDir()
	command.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: noWindow}
	return command.Run()
}

func open(plan Plan) error {
	command := exec.Command(plan.Program, "--restore-last-session")
	if err := command.Start(); err != nil {
		return err
	}
	return command.Process.Release()
}

func unpackImage(string, string, string) error { return ErrPlace }
