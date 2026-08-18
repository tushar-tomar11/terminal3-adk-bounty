# terminal3-adk-bounty

Terminal 3 Agent Developer Kit (ADK) bounty submission — authenticated T3N client, TEE contract build/register/invoke walkthrough, and bug findings against `@terminal3/t3n-sdk` on testnet.

## Layout

```
my-t3n-app/          Node/TypeScript SDK quickstart (all steps in quickstart.ts)
z-tenant-flight/     Rust TEE reference contract (wasm32-wasip2)
images/              Evidence screenshots from the walkthrough
```

## Quick start

```powershell
cd my-t3n-app
npm install
$env:T3N_API_KEY = "<your key from the T3N claim page>"
npx tsx quickstart.ts
```

Build the contract (from repo root, with rustup's `wasm32-wasip2` target):

```powershell
cd z-tenant-flight
$env:RUSTC = "$env:USERPROFILE\.cargo\bin\rustc.exe"
& "$env:USERPROFILE\.cargo\bin\cargo.exe" build --target wasm32-wasip2 --release
```

## Evidence

See `images/` for auth, TenantClient, WASM build, registration, invoke, and project structure screenshots.
