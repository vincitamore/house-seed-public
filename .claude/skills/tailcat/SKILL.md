---
name: tailcat
description: tailcat — point-to-point WireGuard transport between two machines with NO account, control plane, daemon, or root, from a short pasteable token. Upstream Tailscale tool (github.com/tailscale/tailcat), clone at projects/tailcat/, binary at ~/bin/tailcat.exe. Load BEFORE any work that reaches a machine over tailcat, evaluates it for a house surface, or drives its verbs (serve/ping/socks/ssh/cp/ls/recv/genkey/parse/resolve). Use when the need is an ad-hoc encrypted channel between two endpoints that are NOT both on the tailnet — a field box, a peer's machine, a one-shot file handoff, a demo, a recovery path when tailscaled itself is broken. SKIP when both ends are already on the house tailnet (use Tailscale/MagicDNS directly) or when the path is a sanctioned production access route (that is the domain's own access tooling). NOT Tailscale itself (installed separately, still the house fleet transport); NOT the /taildown markup skill; NOT a federation transport — sigillum owns house peer identity.
allowed-tools: Read, Glob, Grep, Bash
---

# tailcat — Tailscale's data plane without its control plane

One side runs a listener and prints a short `tc...` token; the other side pastes that token and gets an end-to-end WireGuard tunnel. DERP relays bootstrap the connection and NAT-hole-punch; the path upgrades to direct peer-to-peer UDP when it can. No account, no `tailscaled`, no root, no routing-table or DNS changes — a single userspace binary on each end.

Upstream clone: `projects/tailcat/` (gitignored, independent working copy). Binary: `~/bin/tailcat.exe`, on PATH.

## §0 · SKILL MAINTENANCE (SELF-UPDATING) — read first

**This is the canonical operating surface for tailcat in this house; a stale skill is worse than none.** When a session learns a durable fact — a verb's real behavior, a transport gotcha, a version drift, a house-network interaction — record it here **in the same change that creates the fact, never batched**; compress a section when it accretes past utility.

- **Admission filter.** Cross-session + load-bearing (a gotcha that bites again, the verb surface, the trust model, a house-network interaction) → here. Deep mechanism write-ups → a `knowledge/` article linked from here. Which integration is live, what is built vs proposed, task status → `context/current-state.md` and the task file, NOT here.
- **Upstream is not ours.** tailcat is an upstream clone, not a house project. Do not patch it in place expecting the change to survive; the clone is a read + build surface. If the house needs behavior upstream lacks, that is a house wrapper, and the wrapper is what this skill grows a section for.
- **Version-pinned claims.** Every behavioral claim below was verified against **v0.4.0 on 2026-08-31** on the Windows primary. Upstream states outright that it has **no API or wire-format stability promise**. On any version bump, re-verify §3, §4 and §7 against the live binary before trusting them.
- **Deferral discipline.** Defer only with a concrete observable trigger, never a calendar bucket.
- **Pinning the release (verified 2026-09-05).** `v0.4.0` is an ANNOTATED tag: the ref resolves to tag object `00b5b089`, and the commit it points at is `ce6fedca` — pin the commit (`git rev-parse v0.4.0^{commit}`), never the ref sha, or a checkout/pin check fails. Upstream's goreleaser builds Linux (amd64/arm64/armv7) and Windows (amd64/arm64) only; **there is no Darwin release asset** — Mac is Homebrew or `go build -tags "$(cat build-tags.txt)" -ldflags "-s -w -X main.version=v0.4.0" ./cmd/tailcat` (CGO off, go 1.27.0 per go.mod). Any house bundling that must be first-class on Mac builds Darwin itself; agora's `vendor-tailcat` workflow is the house instance.

## §1 · THE TRUST MODEL — read before any use

The token IS the credential. Everything else follows from this.

- A `tc...` token embeds the server's **WireGuard node public key** plus enough DERP info to find it. The tunnel address is derived from that key. **Knowledge of the token is sufficient to connect to an open server** — it is a bearer capability, not an identity assertion.
- **Ephemeral keys are the default and the safe one.** Each server run mints a fresh in-memory key; when the process exits, that address is dead forever. A leaked ephemeral token is worthless after the run.
- **A saved key is a standing invitation.** `genkey` writes a key to disk so the address is stable across restarts — which means everyone who was ever given that token can reach every future server on that key. Pair a saved key with `--allow`, always.
- **`--allow` is real, and it is enforced below every service.** It restricts which client public keys may connect. Verified: an unauthorized client gets **silence** — no error, no banner, no evidence a server exists. The mechanism is that an unlisted key never gets a WireGuard peer config, so its handshake is dropped by the device; nothing reaches the TCP stack and no service is ever consulted. This is genuine pre-service authentication, not an application-layer check.
- **`--allow` is a bearer-key ACL, not PKI.** No revocation list, no expiry, no rotation story. Possession of the listed private key is the whole check.
- **`serve no-auth-ssh` means exactly that.** It is a shell with no password and no public-key check, gated *only* by the tunnel. Never run it without `--allow`, and prefer `serve 22` proxying to the real system SSH server when the box has one.

**House posture.** tailcat is sanctioned for ad-hoc, operator-initiated, short-lived channels between machines the operator controls. It is NOT an access path for work production or customer infrastructure — those have sanctioned routes (the domain's own CLIs, a fleet WireGuard road-warrior) with audit trails tailcat does not produce. Introducing an unaudited peer-to-peer tunnel into customer infrastructure is a governance problem before it is a technical one.

## §2 · HOUSE NETWORK GOTCHA — NextDNS and the DERP map

The default DERP map lives at `https://tailcat.dev/derpmap.json`. **The house runs NextDNS, which blocked `tailcat.dev`** (new domain), CNAME-ing it to `blockpage.nextdns.io`. The failure surfaces as a TLS error that looks like a certificate problem and is not:

```
Expand: fetching DERPMap for region -1: Get "https://tailcat.dev/derpmap.json":
tls: failed to verify certificate: x509: certificate signed by unknown authority
```

Diagnose by reading the presented chain. `O=NextDNS Inc., CN=blockpage.nextdns.io` is a DNS block, not interception of a real endpoint:

```sh
echo | openssl s_client -connect tailcat.dev:443 -servername tailcat.dev 2>/dev/null | grep -E "^\s*[0-9] s:|i:"
```

`tailcat.dev` was allowlisted in NextDNS on 2026-08-31 and the default path now works. Two riders that will recur:

- **An allowlist change needs a DNS cache flush.** After allowlisting, `nslookup` returned the true IPs while connections still landed on the blockpage. `ipconfig /flushdns` cleared it. Symptom to recognize: correct `nslookup`, blockpage cert on connect.
- **Only the map host was ever blocked.** The relay nodes are on `ipn.dev` (`tc301a`–`tc304a`) and resolved fine throughout. So the standing bypass, if the map host is ever unreachable again, is to skip the map entirely by baking a relay hostname into the key:

```sh
tailcat genkey --key=<name> --region=tc302a.ipn.dev   # no derpmap fetch at all
```

That is the same mechanism as bring-your-own-DERP (§6), which is why it is worth knowing.

## §3 · VERB SURFACE (v0.4.0)

Server side. Bare `tailcat` is `serve` with no ports: it accepts **one** connection on any port, writes it to stdout, and exits.

```sh
tailcat                              # one-shot pipe to stdout, then exit
tailcat serve 8080,8443              # forward these TCP ports to localhost
tailcat serve 22,80,8000-8999        # ranges are fine
tailcat serve all                    # every port
tailcat serve no-auth-ssh            # auth-free shell (Linux/macOS) — see §1
tailcat serve exit-node              # client reaches the server's whole network
tailcat serve --files=<dir>:ro files # SFTP file service; :ro (default) :rw :wo
tailcat recv <dir>                   # write-only drop box for `tailcat cp`
```

Server flags that matter: `--allow=<nodekey>[,...]` (or `none`), `--full-address` (emit a self-contained token with DERP info embedded, so clients skip the map fetch), `--key`.

Client side. Anywhere a token is accepted, a **DNS name** with a `tailcat=tc...` TXT record works instead.

```sh
echo hi | tailcat <token>            # pipe to the one-shot server
tailcat <token> 8080                 # pipe to a forwarded port
tailcat ping <token>                 # reports DERP vs direct per pong
tailcat ping --until-direct <token>  # keep trying for a direct path; non-zero if none
tailcat ssh [user@]<token> [cmd]     # drives system ssh through the tunnel
tailcat cp report.pdf <token>:       # drives system scp
tailcat cp -r <token>:dir ./dir
tailcat ls -l <token>[:path]         # native SFTP — works with no OpenSSH installed
tailcat socks <token> <cmd>          # runs cmd with all_proxy set to a SOCKS5 over the tunnel
```

Introspection, no connection made:

```sh
tailcat parse <token>     # decode to JSON: ServerPublic, ServerDiscoPublic, Region
tailcat resolve <token>   # short token -> self-contained token with DERP embedded
tailcat printpub          # public key of the client key that would be used
```

## §4 · KEYS

Two roles, one file format, distinguished only by convention and by which magic name auto-loads.

```sh
tailcat genkey --key=default                     # server key; prints the token
tailcat genkey --key=default --fixed-region      # pin the DERP region into key + token
tailcat genkey --key=<n> --region=tc302a.ipn.dev # pin an explicit relay host
tailcat genkey --client --key=client-default     # client key; prints nodekey for --allow
tailcat genkey --list
tailcat genkey --delete --key=<name>
```

- **`default` and `client-default` are magic.** Once `default` exists, plain server mode silently uses it instead of an ephemeral key; every client mode auto-loads `client-default`. The startup line tells you which happened — read it. Force ephemeral with `--key=new`.
- **Storage path is platform-dependent, and the README is Unix-only.** On Windows the keys are at `%APPDATA%\tailcat\keys\<name>.private.json`, **not** the documented `~/.config/tailcat/keys/`. Mode `0600`, dir `0700` on POSIX.
- **`--fixed-region` matters for any published token.** It resolves the nearest region once, at genkey time, and bakes the ID into both key file and token, so restarts rendezvous where the published token says. Without it the default is "re-probe at every startup" — fine for one-offs, wrong for a DNS-published address.
- A client key rejects all region flags; client keys have no DERP region.

## §5 · AUTOMATION SURFACE

This is what makes tailcat scriptable, and it is easy to miss in the help text.

- **`TAILCAT_ADDR_FILE`** — in server mode, writes the token to that path (or to a TCP address with a `tcp:` prefix). This is the correct way to capture a token from a backgrounded server; parsing stderr is fragile.
- **`--json`** — server mode writes `{"listenAddr": ...}` to stdout.
- **`--derpmap-url`** — override the map source.

The working pattern for a scripted server, verified end to end:

```sh
TAILCAT_ADDR_FILE=/tmp/addr.txt tailcat serve --key=<k> --allow=<pub> 8080 >/dev/null 2>err &
SRV=$!
for i in $(seq 1 40); do [ -s /tmp/addr.txt ] && break; sleep 0.5; done
ADDR=$(cat /tmp/addr.txt)
# ... use $ADDR ...
kill $SRV
```

The token is not written until the server is actually listening, so the poll doubles as a readiness gate. Do not chain a client command onto the server launch with `&&` — gate on the file.

## §6 · BRING YOUR OWN RELAY

The free relays are Tailscale-operated, **rate-limited, four regions only** (verified 2026-08-31: `301 nyc`, `302 sfo`, `303 fra`, `304 tok`), and carry no SLA — upstream states access may be revoked at any time. Any house use that would become load-bearing must run its own DERP first, or it is built on someone else's discretion.

Running `derper` (from the tailscale repo) needs a hostname with a TLS cert, which derper can obtain itself. Point a key at it by naming the host as the region:

```sh
tailcat genkey --key=default --region=derp.example.com
```

Tailcat's default map is `https://tailcat.dev/derpmap.json` (regions 301–304). That is **not** Tailscale's control-plane map (`login.tailscale.com/derpmap/default`). Do not point `--derpmap-url` at the latter. A house `derper` must keep `--verify-clients` off: that flag admits tailnet keys via local `tailscaled`, not Tailcat `--allow` keys.

The README's "comma-separate several" hosts is **not failover on v0.4.0 CLI**. `genkey --region=a,b` writes two `Nodes`; `serve` then runs `clearUnnecessaryRegionFields` and keeps `Nodes[:1]`; `ConnInfo` allows one region. The token carries the first hostname only. `--key=new --full-address` still fetches the default map at serve start unless the key already embeds a region.

A house-operated derper would also remove the NextDNS dependency in §2 and the rate limit, and is the precondition for treating tailcat as anything other than ad-hoc. The relay only ever sees encrypted frames; it is a bootstrap and fallback path, not a trusted party. Vendoring the Tailcat binary does not vendor `derper` (official builds omit the relay server) and does not remove the need for a rendezvous host.

## §7 · VERIFIED BEHAVIOR AND GOTCHAS

Established by direct experiment on the Windows primary, v0.4.0, 2026-08-31.

Integration findings against v0.4.0 (2026-09-05, Agora native-transfer probe):

- **Forwarded HTTP loses client identity.** Tailcat authenticates a client key, then proxies to localhost without passing that identity to the application. A shared listener cannot assign per-recipient receipts from the connection. For distinct recipient authority, use one allowlisted server process and one listener/port per recipient, with the application handler closed over that recipient's immutable manifest.
- **Own identity creation atomically.** Upstream `genkey` writes its output without an exclusive-create contract. Concurrent wrapper first use must generate unique temporary keys and publish one with a no-clobber primitive, then read the winning key; do not let two callers overwrite the canonical identity.
- **Keep a multi-request fetch on one client connection.** Real manifest/payload/ACK integration intermittently timed out when it repeatedly started clients using one enrolled key. One persistent HTTP connection passed; upstream's client drains TCP FIN acknowledgements for up to five seconds. In Node, wait for child `close`/stdio drain rather than exiting a pipe guardian on `exit`, which can truncate a complete upstream response.
- **Windows cleanup uses owned handles.** Disconnecting a guardian's IPC channel lets it reap its actual child; killing that guardian with Windows `TerminateProcess` can orphan the child. A child that already exited has no IPC channel to disconnect. Never repair lifecycle by killing a PID loaded from old state.

- **NAT traversal works and is observable.** `ping` reported `pong in 138ms via DERP(1)` then `pong in 0s via 192.0.2.185:56692` — the direct-path upgrade. `ping --until-direct` **measures** that upgrade and exits non-zero if only DERP is available; it is not a transfer gate. Same-machine probes usually go direct; force relay-only by blocking UDP, not by listing a second host.
- **`--allow` verified both directions.** Allowed client pongs; unauthorized client gets `context deadline exceeded` and no information.
- **Path confinement holds.** A `:..` path on the file service returned the served directory, not its parent. Upstream confines via `os.Root`, so neither `..` nor symlinks escape.
- **Transfers are byte-exact and uncompressed.** A 200 KB pull matched SHA-256 end to end. There is no compression anywhere in the path (neither SFTP nor the SSH transport) — compress before sending if it matters.
- **Windows/MSYS path hazard.** The `:ro`/`:rw`/`:wo` suffix on `--files` defeats MSYS path conversion: git-bash rewrote `/tmp/tcx/pub:ro` into `C:\tmp\tcx\pub` and the server refused to start. **Pass a native Windows path** (`cygpath -w`) whenever the argument carries a colon suffix.
- **`cp` and `ssh` shell out to the system `scp`/`ssh`**; `ls` speaks SFTP natively and needs neither. On a box without OpenSSH, `ls` still works and `cp` does not.
- **A client cannot accept inbound connections.** The direction is fixed: server accepts, client dials. Bidirectional needs either a reverse proxy over a client-initiated conn or a tailcat server on both ends.
- **Free-relay region names print oddly.** `# Selected bootstrap relay region 1,` with an empty name is normal when the map is fetched fresh; the region ID is the real signal.

## §8 · LIBRARY EMBEDDING

Importable as `github.com/tailscale/tailcat`. Worth knowing before anyone proposes building on it.

What you get: `Server` (callback-shaped — you set `OnTCP`/`OnTCPForward`, it calls your `func(net.Conn)`) and `Client` (`DialTCPPort`, `DialTCP`, `Ping`). Dialed connections are real `net.Conn` with `CloseWrite`. Multiple clients per server and multiple TCP streams per client both work; the multiplexing is **plain TCP inside one WireGuard tunnel** terminated by an in-process gVisor netstack — there is no bespoke stream abstraction.

What you do not get, and what should govern the build-vs-drive decision:

- **No `net.Listener`.** The server side is callbacks; an accept-shaped adapter is yours to write.
- **No API stability promise**, stated in the package doc and the README.
- **`unsafe` + `reflect` into `tailscale.com` internals.** It reaches an unexported field and panics at runtime with `netstack.Impl has no ipstack field; tailscale.com dep changed?` if upstream renames it. A dependency bump can break you at runtime, not compile time.
- **Process-global mutation**: constructing any Server or Client calls `netns.SetEnabled(false)` process-wide.
- **Heavy.** Each Server and each Client builds a full engine, netmon, dialer and netstack — dozens of goroutines apiece. ~85 indirect modules, the whole `tailscale.com` graph. No CGO required. The official build-tag list (`build-tags.txt`, 70+ omit tags) is effectively mandatory or you link the entire un-omitted feature set.
- **Logging defaults to `log.Printf` and is loud** — it logs the full netmap at info level. Set `Logf` or be flooded.
- **`Server.Start` takes no context**; `Client.Ping` has a hardcoded 10s timeout regardless of the context passed. The first ping can legitimately fail while DERP comes up — retry rather than treating it as a verdict.

**Default to driving the CLI**, which buys the vendor-maintained tag list and process isolation, at the cost of subprocess plumbing plus the `TAILCAT_ADDR_FILE` dance in §5. Reach for the library only when an in-process `net.Conn` is genuinely the requirement, and pin the dependency hard when you do.

## §9 · WHERE tailcat IS AND IS NOT THE ANSWER

The house already has Tailscale on the fleet and a self-hosted forge on the tailnet. That is the standing objection to most tailcat proposals and it should be answered, not skipped.

**tailcat is the better tool when the enrollment ceremony is disproportionate to the need.** That is the primary case, and it is the one to reach for first: quick ephemeral links between machines, and into them, when they either do not need to be on the tailnet or **are not yet** on it — without signing, tagging, ACL decisions and a roster entry. Two populations. **Not-yet-enrolled**: a box mid-provision, a fresh seat, a VM validating an image, anything being imaged before it has an identity. **Never-to-be-enrolled**: a machine the operator does not administer, a peer's box, a one-shot handoff outside the house, a demo. Also the recovery path when tailscaled itself is the broken thing. Its distinguishing properties are no-account, no-daemon, no-root, and an address that dies with the process — nothing left behind to inventory, rotate or revoke.

Pair this with `--allow` rather than treating it as the relaxed option: a not-yet-enrolled box is usually also the least hardened one, and `serve 22` beats `no-auth-ssh` on anything running a real SSH daemon.

**Tailscale remains the answer when** both ends are house-owned and **persistent** — that word carries the weight. Enrollment cost is proportionate for a relationship that will last and disproportionate for an afternoon. Stable identity, ACLs, MagicDNS and an audit surface are things tailcat deliberately does not have.

**Do not mistake skipping enrollment for solving it.** tailcat removes the *need* for enrollment in transient cases; it does not give the persistent fleet a coordinator, and it has none itself. Durable enrollment is a separate open question.

**Do not reach for tailcat** as a federation transport — house peer identity is sigillum's jurisdiction and tailcat's bearer-token model carries no identity. Do not reach for it as a production or customer access path (§1). Do not build anything load-bearing on the free relays (§6).

Where "what's next" lives — NOT in this skill: the ranked candidate surfaces, their objections, and the concrete trigger that licenses each one live in. That register also records the settled rejection of tailcat as a federation transport, so it is not re-proposed. Live task status → `context/current-state.md`.

---
Companions: [[knowledge/architecture/patterns/skill-authoring-disciplines]] · `/iron-rod` (the other first-party network-reaching CLI) · upstream clone `projects/tailcat/`
