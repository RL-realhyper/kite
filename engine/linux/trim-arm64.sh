#!/bin/bash
set -euo pipefail

src="$1"
before="$(du -s --block-size=1G "${src}" | cut -f1)"

rm -rf \
  "${src}/third_party/llvm" \
  "${src}/third_party/llvm-bootstrap" \
  "${src}/third_party/llvm-bootstrap-install" \
  "${src}/third_party/llvm-instrumented" \
  "${src}/third_party/llvm-build-tools" \
  "${src}/third_party/rust-src/build" \
  "${src}/third_party/rust-toolchain-intermediate/llvm-host-build" \
  "${src}/third_party/rust-toolchain-intermediate/beta-sysroot" \
  "${src}/third_party/rust-src/src/llvm-project"

compiler="${src}/third_party/llvm-build/Release+Asserts"
if [ -d "${compiler}" ]; then
  find "${compiler}" -path "${compiler}/lib/clang" -prune -o -type f -name '*.o' -exec rm -f {} +
  find "${compiler}/lib" -maxdepth 1 -type f \( -name 'libLLVM*.a' -o -name 'libclang[A-Z]*.a' -o -name 'liblld*.a' -o -name 'libPolly*.a' \) -exec rm -f {} +
fi

crubit="${src}/crubit/target/release"
rm -rf "${crubit}/deps" "${crubit}/build" "${crubit}/incremental"

"${compiler}/bin/clang" --version | head -1 || echo "::warning title=Arm compiler::clang does not start outside the build container"
echo "::notice title=Arm source trimmed::From ${before} GB to $(du -s --block-size=1G "${src}" | cut -f1) GB"
