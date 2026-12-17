def read(path):
    with open(path, encoding="utf-8", newline="") as handle:
        return handle.read().replace("\r\n", "\n")


def has_windows_endings(path):
    return path.is_file() and b"\r\n" in path.read_bytes()


def write(path, text):
    ending = "\r\n" if has_windows_endings(path) else "\n"
    with open(path, "w", encoding="utf-8", newline=ending) as handle:
        handle.write(text.replace("\r\n", "\n"))
