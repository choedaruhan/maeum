# Blood API spike (Task 1)

Toolchain: `blood 0.0.29 (#c8e66b85)` on macOS arm64. `blood --version`, installed to `~/.blood/bin`.

## Package layout (verified)

- Root `package.blood`: `Package { name: "maeum", entry: "maeum.main", version: "0.0.1" }`.
- Sources live under `src/` (`src/main.blood`, `src/<module>.blood`, sibling tests `src/<module>_tests.blood`). `blood check`, `blood test`, `blood run` work with this layout.
- A `.blood` file starts with `namespace maeum.<module>` (or `namespace maeum`). No imports: write `maeum.other.fn(...)`.
- Tests: `test "name" { ... }` in a `*_tests.blood` file in the same namespace; `assert expr`. Seeded test: `test "name" (seed: u64, mut t: std.Tape)` with `t.pick(n)`.
- `blood test path/to/x_tests.blood` runs one test file (also `blood test` runs the whole package). Tests get host services by default, and `provide { ... } { ... }` wires layers.

## std APIs confirmed via `blood map --sig` / `blood show --docs`

### str / text / bytes
- `str`: `.len()->u64`, `.starts_with(str)->bool`, `.ends_with(str)->bool`, `.contains(str)->bool`, `.trim()->str`, `.split(str)->Vec<str>`, `.lines()->Vec<str>`, `.replace(str,str)->str`, `.find(str)->u64 fails NotFound`, `.byte(u64)->u8`, `.clone()->str`.
- `std.text.join(Vec<str>, str)->str`, `std.text.show<T:Show>(T)->str`, `std.text.push_u64(mut s: str, u64)`.
- `std.bytes.of_str(str)->Vec<u8>`, `std.bytes.Bytes.view_of()->[u8]`, `Bytes.to_str()->str fails Malformed`.
- `std.enc.hex_str([u8])->str`, `std.enc.hex_digit_lower(u64)->u8`.
- `std.num.parse_u64(str) fails { Malformed, std.Overflow }`, `std.num.parse_f64(str) fails { Malformed }`.

### hash
- `std.hash.xxh64(data: [u8], seed: u64) -> u64`; `std.hash.blake3(bytes: [u8]) -> [u8; 32]`.
- `maeum.hash.short_hash` = 16 lowercase hex chars of `std.hash.xxh64(std.bytes.of_str(text), 0)` (format nibbles with `std.enc.hex_digit_lower`).

### json (`std.json`)
- Typed: `@derive(std.Json)` on a struct/enum, `std.json.encode<T>(T)->str`, `std.json.decode<T>(str)->T fails { std.json.Bad }`.
- Dynamic DOM: `std.json.Value` enum (`Null, Bool{value}, Number{value}, Str{value}, List{items}, Object{keys,values}`), `std.json.decode<std.json.Value>(text) -> Value fails { std.json.Bad }`.
  - `v.get(key: str) -> Value fails { NotFound }`; `v.at(i) -> Value fails { NotFound }`.
  - `std.json.object() -> ObjectBuilder`; `.push(key, value)`; `.finish()->Value`.
  - Encode a `Value` with `std.json.encode<Value>(v)` (per dom.blood: Show formats as compact RFC 8259 JSON).

### filesystem (`std.sys.Fs` — `needs { std.sys.Fs }`)
`read_text(path)->str fails {IoError, Malformed}`, `read(path)->Vec<u8>`, `write(path, Vec<u8>)`, `write_atomic(path, [u8])`, `list(dir)->Vec<DirEntry> fails IoError`, `stat(path)->Stat`, `exists(path)->bool`, `make_dir_all(path)`, `remove(path)`, `remove_tree(path)`, `rename(from,to)`, `copy_file(from,to)->u64`, `lstat(path)->Stat`, `read_link(path)->str`.
- `DirEntry { name: str, kind: std.sys.FileKind, hidden: bool }`; `FileKind { File, Dir, Symlink, Other }`.
- Test layers: `provide { std.sys.MemFs }` (virtual FS; relative paths from `.`, absolute from `/`), `provide { std.sys.Clock.Fixed }` (now = 0), `provide { std.sys.Stdio.Capture }` (with `Stdio.Capture.stdout_text()`, `stderr_text()`, `clear_stdout()`...), `std.r#test.TempDir.with_prefix(str)` (real FS temp dir, linear; `.path()`, `.close(move t)`), `std.sys.Env.Test` (`Env.Test.set(name, value)`, `Env.Test.clear_args()`, `Env.Test.push_arg(a)`).

### time / env / stdio / os
- `std.sys.Clock` service: `fn now() -> u64` (ns). `provide { std.sys.Clock.Fixed }` → 0.
- `std.sys.Env`: `var(name)->Option<str>`, `var_non_empty(name)->Option<str>`, `vars()->Vec<(str,str)>`.
- `std.sys.Stdio`: `write_out([u8]) fails IoError`, `eprintln(str) fails IoError`.
- `std.os.args()->Vec<str>` needs `{ std.sys.Env }`.

### process (`std.sys.Process`)
- `std.sys.command(program: str) -> std.sys.Command`; `std.sys.arg(mut cmd, a: str)`; `std.sys.in_dir(mut cmd, cwd: str)`; `std.sys.timeout(mut cmd, ns: u64)`.
- `Command` fields: `program`, `args`, `cwd`, `env: Option<Vec<str>>` (KEY=VALUE, replaces env), `stdout`, `stderr`, `timeout_ns`. `Output { status: std.sys.Exit, stdout: str, stderr: str, timed_out: bool, elapsed_ms: u64 }`. `Exit { Code{code:u8}, Signal{number:u8}, Unknown }`.
- `std.sys.Process.run_status(cmd) -> Output fails { std.sys.IoError }` (status as data; `run` fails Nonzero). Needs `{ std.sys.Process }`.
- `std.sys.Process.Test` layer: exit 0, empty stdout always (not programmable).

### path
- `std.path.join(a, b) -> str`, `std.path.parent(p) -> str fails NotFound`, `std.path.normalize(str)->str`, `std.path.file_name_in(...)`.

### service / layer
- `pub service Thinker { fn think(...) -> Option<str>; }` (see std/sys.blood Clock service for shape).
- Parameterized layer with state: `pub layer std.sys.Env.Fixed(move map: std.sys.EnvMap): std.sys.Env`; tests do `provide { std.sys.Env.Fixed(m) }`. So `pub layer Thinker.Fake(move response: Option<str>): Thinker` with `provide { maeum.thinker.Thinker.Fake(.Some(text)) }` is the pattern for tests.
- Layer with needs: `layer S.Wrap: S needs { S }` (effects guide). `provide { S.Layer } { body }` wires it.

### cli derive
- `@derive(cli.Command)` on a struct → options/flags/positionals; on an enum → subcommands (variant name in kebab-case; variant holding only `Command` types adds its options/subcommands).
- `cli.parse<T: Command>(args: Vec<str>) -> T fails { cli.Usage }`; `cli.report(u)` prints usage and returns exit code (2). See `skills/blood/examples/cli/main.blood` in the Blood repo for a working example. Enum default-subcommand syntax: check `std/cli/derive_tests.blood` before relying on it; manual dispatch on `std.os.args()[1]` is the fallback.

## Notes / deviations

- Package files confirmed to work under `src/` (plan keeps `src/` paths).
- `blood test` before a function exists reports `unbound_name` and exits non-zero (RED).
