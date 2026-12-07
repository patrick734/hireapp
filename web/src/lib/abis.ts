import { parseAbi } from "viem";

export { hireAbi } from "./contract-abis";

/** ElyNames: a label's wallet, and a wallet's primary name. */
export const elyResolverAbi = parseAbi(["function resolve(string label) view returns (address)"]);
export const elyReverseAbi = parseAbi(["function nameOf(address account) view returns (string)"]);
