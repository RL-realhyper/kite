import os
import shutil
import sys
import tarfile

import trees

PREFIX = "build/src/"
CHUNK = 1 << 20


def prune(fresh):
    for name in trees.LEFT_ALONE:
        path = os.path.join(fresh, name.rstrip("/"))
        if os.path.isdir(path) and not os.path.islink(path):
            shutil.rmtree(path)
        elif os.path.lexists(path):
            os.remove(path)
    print("Set aside only the source the earlier build is compared with")


def same_content(path, member, stream):
    if os.path.islink(path) or not os.path.isfile(path) or os.path.getsize(path) != member.size:
        return False
    source = stream.extractfile(member)
    with open(path, "rb") as mine:
        while True:
            theirs = source.read(CHUNK)
            if mine.read(len(theirs)) != theirs:
                return False
            if not theirs:
                return True


def same(fresh, name, member, stream):
    path = os.path.join(fresh, name)
    if member.issym():
        return os.path.islink(path) and os.readlink(path) == member.linkname
    return member.isfile() and same_content(path, member, stream)


def thin(fresh):
    kept = removed = 0
    with tarfile.open(fileobj=sys.stdin.buffer, mode="r|") as stream:
        for member in stream:
            if not member.name.startswith(PREFIX) or not (member.isfile() or member.issym()):
                continue
            name = member.name[len(PREFIX) :]
            if not trees.is_source(name) or trees.was_kites(name):
                continue
            if same(fresh, name, member, stream):
                os.remove(os.path.join(fresh, name))
                removed += 1
            else:
                kept += 1
    print(f"Dropped {removed} unchanged source files and kept {kept} that differ")


def main():
    fresh = sys.argv[1]
    if sys.argv[2:] == ["--prune"]:
        prune(fresh)
    else:
        thin(fresh)


main()
