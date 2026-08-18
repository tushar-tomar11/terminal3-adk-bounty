# Terminal3 ADK — Testnet Onboarding

Superteam Earn bounty submission — LOL ventures / Terminal3

## What I Completed
- ✅ Created Agent ID (DID): `did:t3n:b59b0eac373f6597ef12fdd8271468cef4fe1bf7`
- ✅ Claimed free test tokens via SSO
- ✅ Completed Quickstart — authenticated connection to testnet
- ✅ Completed Walkthrough — Set Up Dev Env (TenantClient)
- ✅ Cloned and built `z-tenant-flight` Rust TEE contract
- ✅ Registered contract on testnet: `z:b59b0eac373f6597ef12fdd8271468cef4fe1bf7:my-flight-contract` (contract_id: `723`)
- ✅ Attempted contract invocation (see Bug Log)

## Setup

```bash
cd my-t3n-app
npm install
export T3N_API_KEY="your_key"
npx tsx quickstart.ts
```

PowerShell:

```powershell
cd my-t3n-app
npm install
$env:T3N_API_KEY = "your_key"
npx tsx quickstart.ts
```

## Evidence

Screenshots in [`images/`](./images/):

| File | What it shows |
|------|----------------|
| `ss1_auth.png` | `Connected as: did:t3n:…` |
| `ss2_tenant.png` | `TenantClient ready` |
| `ss3_wasm_build.png` | Built `z_tenant_flight.wasm` (~198 KB) |
| `ss4_registered.png` | Contract registered — script name + contract_id `723` |
| `ss5_invoke.png` | Invocation error (secrets map ACL deny) |
| `ss6_project.png` | Repo layout (`my-t3n-app` + `z-tenant-flight`) |
| `quickstart-full-run.txt` | Full terminal transcript |

## Bug Log

### Bug 1 — `TenantClient` control-plane calls omit `script_name`
**Step:** Set Up Dev Env / Register TEE contract (`tenant.tenant.me()`, `tenant.tenant.claim()`, `tenant.contracts.register()`)
**Error:** `RpcError: RPC Error: Invalid action request: missing field \`script_name\` at line 1 column 201` (`code: RPC_ERROR`, `rpcMethod: action.execute`, `httpStatus: -32602`)
**Reproduction:** Authenticate with `@terminal3/t3n-sdk@4.40.0` on testnet, construct `TenantClient`, then call `tenant.contracts.register({ tail, version, wasm })` (or `tenant.tenant.me()` / `claim()`). Every control call routed through `TenantClient` fails the same way; `t3n.getUsage()` still works.
**Status:** Open / Worked around by calling `t3n.executeWithBlob({ script_name: "tee:tenant/contracts", script_version, function_name: "contract-register", input: { name, version } }, wasmBlob)` — registration succeeded as contract_id `723`. Request IDs: `b5403bf5-ca3e-41d0-8814-8699be9f6068`, `8a0cc64f-4d02-4497-ace0-d1171bcfd247`.

### Bug 2 — SDK obfuscated package
**Step:** Debugging any error
**Error:** `@terminal3/t3n-sdk` dist is minified with short variable names — impossible to trace errors through the SDK source
**Impact:** When an error occurs inside the SDK, the stack trace points to mangled code, making it very hard to distinguish a user error from an SDK bug
**Suggestion:** Publish a source map or unminified dev build

### Bug 3 — `unsafe_trust_server` / required `trustAnchor` (docs vs SDK)
**Step:** `new T3nClient({ ... })` / handshake
**Error:** `T3nConfigError: T3nClient: \`trustAnchor\` is required and must be either a TrustAnchor ({ expected_peer_ids, rtmr3_allowlist }) … or the explicit opt-out { unsafe_trust_server: true }`
**Reproduction:** Follow the published Quickstart sample on `@terminal3/t3n-sdk@4.40.0` without passing `trustAnchor`. Multiple developers also report `TypeError: Cannot read property 'unsafe_trust_server' of undefined` around handshake when the anchor is missing/mis-shaped.
**Status:** Worked around by `const trustAnchor = await fetchTrustedManifest("testnet")` and passing it into `T3nClient`. Docs Quickstart still omits this — flagged as a doc/SDK gap.

### Bug 4 — Docs export name mismatch (`getScriptVersion`)
**Step:** Invoke contract walkthrough
**Error:** Docs import `getScriptVersion` from `@terminal3/t3n-sdk`, but the published package only exports `getContractVersion`
**Reproduction:** Copy the invoke-contract sample from docs into a TypeScript project using SDK 4.40.0
**Status:** Worked around by using `getContractVersion`

### Bug 5 — Invoke fails without secrets map ACL (expected for bonus path)
**Step:** `search-offers` after self-grant
**Error:** `contract error: kv read: kv_store.get on 'z:…:secrets' read denied: access denied: TenantContract(…/723) cannot read map "z:…:secrets"`
**Reproduction:** Register contract, create self-grant via `agent-auth-update`, call `search-offers` without creating/seeding the `secrets` map or granting the contract read ACL
**Status:** Expected without Duffel key / secrets map setup — documented as invocation evidence (request id `2337882e-ddc5-485d-91bb-407c25f16042`)

## Bonus Use Case: Confidential AI Model Verifier

**Problem:** AI agents make high-stakes decisions (hiring, loans, medical) with no way to prove what input data was used — without exposing private user data.

**T3N Solution:**
- TEE contract receives inference request
- Executes model logic inside the enclave
- Returns result + cryptographic attestation of execution
- User PII (medical/financial data) resolved via `http-with-placeholders` — never enters WASM

**WIT interface sketch:**
```wit
interface contracts {
  verify-inference: func(req: generic-input) -> result<list<u8>, string>;
  get-attestation:  func(req: generic-input) -> result<list<u8>, string>;
}
```

**Business case:** Compliance teams, regulated industries, auditable AI pipelines
