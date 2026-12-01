---
type: knowledge
created: '2026-03-04'
updated: '2026-03-04'
tags:
  - federation
  - auth
  - vitrum
  - axum
  - api-design
title: 'Federation Auth: Peer-Facing vs Local-Facing Endpoint Classification'
---
# Federation Auth: Peer-Facing vs Local-Facing Endpoint Classification

## The Problem

Federation endpoints serve two audiences with fundamentally different auth needs:
1. **Remote peers** calling in (e.g., sending a document to us)
2. **The local user's UI** calling out (e.g., adopting a document from a peer)

Applying a single auth model to both creates either:
- Over-protection: local UI can't call its own endpoints without a peer token
- Under-protection: remote peers can mutate without proving identity

## The Pattern

Classify every mutating endpoint by **who calls it**:

| Classification | Auth model | Example endpoints |
|---------------|-----------|-------------------|
| **Peer-facing** (remote peer → us) | `RequireAuth` / `OptionalAuth` extractor | `receive`, `shared/respond` |
| **Local-facing** (our UI → us) | Identity-exists check (503 without) | `adopt`, `send`, `shared/resolve` |
| **Read-only** (anyone) | None | `hello`, `search`, `files`, `peers` |

### Peer-facing: RequireAuth
Remote peers proved identity via challenge-response and hold a session token. These endpoints validate the token via Axum extractor.

### Local-facing: Identity guard
The user's own UI doesn't need to prove it's a peer — it's the local operator. But these endpoints need identity loaded because they interact with the federation (tagging documents with federation metadata, authenticating with remote peers, etc.).

```rust
async fn require_identity_or_503(state: &FederationState) -> Result<(), StatusCode> {
    if state.app_state.identity.read().await.is_none() {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    }
    Ok(())
}
```

## Progressive Security (Graceful Degradation)

When no identity is loaded, the instance operates in degraded mode:
- Read endpoints work normally (discovery is open)
- `receive` accepts without auth (OptionalAuth — logs warning)
- `adopt`/`send`/`resolve` return 503 (need identity to participate)
- Polling doesn't attempt authentication

When identity IS loaded, all mutations require appropriate auth.

## Axum Extractor Wiring

For `RequireAuth` to work with composite state (`Arc<FederationState>`), implement the custom `FromRef` trait:

```rust
impl FromRef<Arc<FederationState>> for Arc<SessionStore> {
    fn from_ref(state: &Arc<FederationState>) -> Self {
        Arc::clone(&state.session_store)
    }
}
```

This is the single bridge that makes `RequireAuth` extractable. Without it, Axum can't pull `SessionStore` from the composite state type.

## Related

- — refines this classification: some routes need to be excluded from the dual-audience namespace entirely (topology), not just auth-gated within it (extractor)
