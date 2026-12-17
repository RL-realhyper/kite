import filecmp
import os
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor

import trees


def differs(new, old, is_link):
    if is_link or os.path.islink(old):
        return not (is_link and os.path.islink(old) and os.readlink(new) == os.readlink(old))
    return not os.path.isfile(old) or not filecmp.cmp(new, old, shallow=False)


def place(new, old, is_link):
    os.makedirs(os.path.dirname(old), exist_ok=True)
    if os.path.lexists(old):
        os.remove(old)
    if is_link:
        os.symlink(os.readlink(new), old)
    else:
        shutil.copyfile(new, old)
        shutil.copymode(new, old)


def main():
    fresh, kept = sys.argv[1:3]
    files = {name: entry.is_symlink() for name, entry in trees.source_files(fresh)}
    paths = lambda name: (os.path.join(fresh, name), os.path.join(kept, name))
    with ThreadPoolExecutor(8) as pool:
        answers = pool.map(lambda item: differs(*paths(item[0]), item[1]), files.items())
        changed = [name for name, different in zip(files, answers) if different]
    removed = [name for name, _ in trees.source_files(kept) if trees.was_kites(name) and name not in files]
    trees.report(changed, removed)
    for name in changed:
        place(*paths(name), files[name])
    for name in removed:
        os.remove(os.path.join(kept, name))


main()
