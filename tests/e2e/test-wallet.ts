/**
 * TEST-ONLY EIP-1193 wallet for end-to-end runs.
 *
 * Injected into a Playwright page as `window.ethereum`. Keys are throwaway
 * accounts generated per run; they never touch the application, which only
 * ever sees signatures and transaction hashes (exactly as with MetaMask).
 * Never use this in production.
 */
import type { BrowserContext } from "playwright";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { toHex, type Hex } from "viem";

export interface WalletOptions {
  privateKey: Hex;
  rpcUrl: string;
  chainId: number;
}

async function rpc(url: string, method: string, params: unknown[] = []) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }) });
  const data = (await res.json()) as { result?: unknown; error?: { message: string; code: number; data?: unknown } };
  if (data.error) {
    const err = new Error(data.error.message) as Error & { code: number; data?: unknown };
    err.code = data.error.code;
    err.data = data.error.data;
    throw err;
  }
  return data.result;
}

export async function installTestWallet(context: BrowserContext, opts: WalletOptions): Promise<PrivateKeyAccount> {
  const account = privateKeyToAccount(opts.privateKey);
  const address = account.address.toLowerCase();

  await context.exposeBinding("__e2eWallet", async (_src, method: string, params: unknown[]) => {
    switch (method) {
      case "eth_requestAccounts":
      case "eth_accounts":
        return [address];
      case "eth_chainId":
        return toHex(opts.chainId);
      case "net_version":
        return String(opts.chainId);
      case "wallet_addEthereumChain":
      case "wallet_switchEthereumChain":
        return null;
      case "wallet_getSnaps":
        return {};
      case "personal_sign": {
        const [message] = params as [string, string];
        const text = message.startsWith("0x") ? Buffer.from(message.slice(2), "hex").toString("utf8") : message;
        return account.signMessage({ message: text });
      }
      case "eth_sendTransaction": {
        const [tx] = params as [{ to: Hex; data?: Hex; value?: Hex; gas?: Hex; gasPrice?: Hex; nonce?: Hex }];
        const nonce = tx.nonce ?? ((await rpc(opts.rpcUrl, "eth_getTransactionCount", [address, "pending"])) as Hex);
        const gasPrice = tx.gasPrice ?? ((await rpc(opts.rpcUrl, "eth_gasPrice")) as Hex);
        const gas = tx.gas ?? ((await rpc(opts.rpcUrl, "eth_estimateGas", [{ from: address, to: tx.to, data: tx.data, value: tx.value }])) as Hex);
        const signed = await account.signTransaction({
          type: "legacy",
          chainId: opts.chainId,
          to: tx.to,
          data: tx.data,
          value: tx.value ? BigInt(tx.value) : 0n,
          gas: BigInt(gas),
          gasPrice: BigInt(gasPrice),
          nonce: Number(BigInt(nonce)),
        });
        return rpc(opts.rpcUrl, "eth_sendRawTransaction", [signed]);
      }
      default:
        return rpc(opts.rpcUrl, method, params ?? []);
    }
  });

  // Plain string (not a serialized function): tsx/esbuild helper injection would break in the page.
  await context.addInitScript(`
    window.ethereum = {
      isE2ETestWallet: true,
      request: function (args) { return window.__e2eWallet(args.method, args.params || []); },
      on: function () {},
      removeListener: function () {}
    };
  `);
  return account;
}
