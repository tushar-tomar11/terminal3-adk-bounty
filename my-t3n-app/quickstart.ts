import {
  T3nClient,
  TenantClient,
  setEnvironment,
  loadWasmComponent,
  eth_get_address,
  metamask_sign,
  createEthAuthInput,
  getNodeUrl,
  fetchTrustedManifest,
  getContractVersion,
} from "@terminal3/t3n-sdk";
import { readFile } from "fs/promises";

setEnvironment("testnet"); // SDK defaults to production — always set this explicitly

const T3N_API_KEY = process.env.T3N_API_KEY!;
const wasmComponent = await loadWasmComponent(); // all crypto runs inside this component
const address = eth_get_address(T3N_API_KEY);
// SDK ≥4.x requires a trust anchor (docs quickstart omits this — fetch the operator-signed manifest)
const trustAnchor = await fetchTrustedManifest("testnet");

const t3n = new T3nClient({
  wasmComponent,
  trustAnchor,
  handlers: {
    EthSign: metamask_sign(address, undefined, T3N_API_KEY),
  },
});

await t3n.handshake();
const did = await t3n.authenticate(createEthAuthInput(address));
const tenantDid = did.value; // did:t3n:... — reuse this exact variable in every later step

console.log("✅ Step 1 — Connected as:", tenantDid);

// --- Set Up Dev Env: TenantClient (appended to same file so t3n/tenantDid stay in scope) ---
const tenant = new TenantClient({
  t3n, // the T3nClient authenticated above
  baseUrl: getNodeUrl(), // active node from setEnvironment()
  tenantDid, // never hardcode — always from authenticated session
});

// SDK ≥4.x: helpers live under tenant.tenant / tenant.maps / tenant.contracts
// tenant.tenant.me() currently fails (missing script_name) — construction is enough
console.log("✅ Step 2 — TenantClient ready.");

const usage = await t3n.getUsage();
console.log("Usage balance available:", usage.balance?.available);

// ─── STEP 3: Register the TEE contract ────────────────────────────────────
const WASM_PATH =
  "../z-tenant-flight/target/wasm32-wasip2/release/z_tenant_flight.wasm";
const CONTRACT_TAIL = "my-flight-contract";
const CONTRACT_VERSION = "0.1.1"; // bump if "version is not higher than current"

const wasmBytes = await readFile(WASM_PATH);
const tenantId = tenantDid.slice("did:t3n:".length);
const scriptName = `z:${tenantId}:${CONTRACT_TAIL}`;

let contractId: number;

// Docs path: tenant.contracts.register({ tail, version, wasm })
// BUG: @terminal3/t3n-sdk@4.40.0 TenantClient omits script_name on action.execute
//      → RPC -32602 "missing field `script_name`". Workaround below uses the
//      public t3n.executeWithBlob API against tee:tenant/contracts@1.26.0.
try {
  const result = await tenant.contracts.register({
    tail: CONTRACT_TAIL,
    version: CONTRACT_VERSION,
    wasm: wasmBytes,
  });
  contractId = result.contract_id;
} catch (regErr: any) {
  console.log(
    "⚠️  tenant.contracts.register failed (documented bug):",
    regErr?.message || regErr,
  );
  console.log("   Falling back to t3n.executeWithBlob + tee:tenant/contracts::contract-register");

  const tenantContractVersion = await getContractVersion(
    getNodeUrl(),
    "tee:tenant/contracts",
  );
  const raw = await t3n.executeWithBlob(
    {
      script_name: "tee:tenant/contracts",
      script_version: tenantContractVersion,
      function_name: "contract-register",
      input: {
        name: scriptName,
        version: CONTRACT_VERSION,
      },
    },
    new Blob([wasmBytes]),
  );
  const parsed = JSON.parse(raw) as { name: string; contract_id: number };
  contractId = parsed.contract_id;
}

console.log(`✅ Contract registered!`);
console.log(`   Script name : ${scriptName}`);
console.log(`   Contract ID : ${contractId}`);

// ─── STEP 4: Invoke contract (self-call demo) ─────────────────────────────
// Docs mention getScriptVersion — actual SDK export is getContractVersion.
try {
  const version = await getContractVersion(getNodeUrl(), scriptName);

  // Self-grant: user authorizes themselves to invoke their own contract
  const userContractVersion = await getContractVersion(
    getNodeUrl(),
    "tee:user/contracts",
  );
  await t3n.execute({
    script_name: "tee:user/contracts",
    script_version: userContractVersion,
    function_name: "agent-auth-update",
    input: {
      agents: [
        {
          agentDid: tenantDid, // self-grant: tenant acts as its own agent
          scripts: [
            {
              scriptName: scriptName,
              versionReq: version,
              functions: ["search-offers"],
              allowedHosts: ["api.duffel.com"],
            },
          ],
        },
      ],
    },
  });
  console.log("✅ Self-grant created");

  // Invoke search-offers
  const searchResult = await t3n.executeAndDecode({
    script_name: scriptName,
    script_version: version,
    function_name: "search-offers",
    input: {
      origin: "LHR",
      destination: "JFK",
      departure_date: "2026-09-01",
      cabin_class: "economy",
      adult_count: 1,
    },
  });
  console.log("✅ search-offers result:", JSON.stringify(searchResult, null, 2));
} catch (err: any) {
  console.log("⚠️  Invocation error (expected without Duffel key):");
  console.log("   Message:", err?.message || err);
  if (err?.detail) console.log("   Detail:", err.detail);
  console.log("   This error is documented in the bug report.");
}
