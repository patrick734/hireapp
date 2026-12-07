/**
 * Every setting for the Hire site lives here. Until Hire's address is set, the site shows its pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Hire",
    ticker: "HIRE",
    tagline: "Escrow for freelance work on Elysium, paid in HYPE. Fund a deal milestone by milestone; the freelancer is paid as the work is delivered.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    hire: "0x89CBA5E3D117914D0116cF0210c073F88fb833ED" as `0x${string}` | "",
    feeVault: "0x6D4381829150784A41061f7EdaB4fDDC6896D75d" as `0x${string}` | "",
    /** The $HIRE token, once launched on Montra. */
    token: "" as `0x${string}` | "",
  },
  /** Block Hire was deployed at: delivery notes are read from logs from here on. */
  deployBlock: 19106249,

  /** ElyNames on Elysium, for showing names next to wallets and accepting name.ely in forms. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** Quick picks and defaults when opening a deal. */
  deal: {
    /** Days the freelancer has to accept. */
    acceptDays: [1, 3, 7],
    /** Days until the deadline for delivering every milestone. */
    deadlineDays: [7, 14, 30, 60],
    /** Days the client has to review each delivery before it pays out by itself. */
    reviewDays: [2, 3, 7],
    /** The arbiter's cut of a disputed milestone they settle, in percent. */
    arbiterCuts: [2, 5, 10],
    /** HYPE amounts suggested for a milestone. */
    amounts: [0.5, 1, 5, 10],
  },
  /** How many of the newest deals the home page lists. */
  dealsShown: 20,
  /** Block range per log request when reading delivery notes (public RPCs cap it). */
  logChunk: 50_000,

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://hire.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once Hire's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.hire);
