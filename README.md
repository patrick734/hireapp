# Hire ($HIRE)

Escrow for freelance work on **Elysium mainnet** (chain 99901), paid in HYPE. A client opens a deal for a named
freelancer and locks the full price in the contract, split into milestones. The freelancer accepts, delivers each
milestone, and is paid as the client releases it. If the client goes quiet, the review time runs out and the
milestone pays out anyway. A milestone not delivered by the deadline can be refunded. Disputes go to an arbiter both
sides agreed to, an agreed split, or a half split after 60 days.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Hire`, `HireFeeVault`, tests (incl. a fuzz test of the accounting), deploy and verify scripts |
| `web/` | Next.js site: open a deal (milestones, windows, optional arbiter, `.ely` names), a page per deal with each party's steps, my deals and claims, a wallet's record, docs |
| `brand/` | Token image, X profile picture and banner |

## The contract

- **Open.** `open(NewDeal)` is payable: send exactly the sum of the milestones. The deal names the freelancer, an
  optional arbiter and their cut (`arbiterBps`, up to 10%), `acceptBy` (1 hour to 30 days away), `deadline` (after
  `acceptBy`, within 365 days), `reviewTime` (1 to 30 days), a title (up to 100 bytes), terms (up to 1000 bytes) and
  1 to 20 milestone amounts.
- **Accept / cancel.** The freelancer `accept(id)`s before `acceptBy`. Until they do, the client can `cancel(id)` and
  get everything back, also after `acceptBy` has passed.
- **Deliver.** `deliver(id, i, note)` by the freelancer starts the review time. The note (up to 300 bytes, a link to
  the work, say) is in the `Delivered` event.
- **Review.** The client `release(id, i)`s it, or `dispute(id, i)`s it before the review time ends. After that,
  anyone can `autoRelease(id, i)` to the freelancer. The client may also release any open milestone early.
- **Late.** `refundLate(id, i)`: after the deadline, the client takes back a milestone that was never delivered.
- **Give back.** `refund(id, i)`: the freelancer returns any open milestone to the client.
- **Disputes.** The arbiter `decide(id, i, toFreelancer)`s, keeping their cut; or both sides `offer(id, i,
  toFreelancer)` the same split; or after 60 days anyone can `timeOut(id, i)` for a half split.
- **Claim.** `claim(wallet)` (anyone may call; it pays that wallet). Every payout is credited and pulled, so no one
  can block a step by refusing HYPE.
- **Fees.** `feeBps` (1% at launch, capped at 3%) is taken only from HYPE paid to the freelancer, and sent to the fee
  vault. Refunds and arbiter cuts are never charged.
- **Record.** `records(wallet)`: milestones released, refunded and disputed, and HYPE earned as a freelancer.
- **Reading.** `getDeal(s)`, `dealsOf(wallet)`, `dealCount`, `owed`, `offerBy`, `offerAmount`, `totalEscrowed`,
  `totalPaid`; events `Opened`, `Accepted`, `Cancelled`, `Delivered`, `Disputed`, `Offered`, `Settled`, `Claimed`.
- **Owner:** can change only the fee. It can't touch a deal's HYPE or HYPE that's owed.

## Tests

```bash
cd contracts && npm install && forge test        # 10 tests incl. a fuzz test: every wei in is owed to someone or went to the vault
cd ../web && npm install && npm run typecheck && npm run build
```

The site was tested end to end on an Elysium fork with three browser wallets (client, freelancer, arbiter):
- the client opened a 3 HYPE deal with two milestones and an arbiter at 5% through the form, and landed on its page;
- the freelancer accepted and delivered milestone 1 with a link, which showed as the delivery note; the client
  released it;
- milestone 2 was delivered, disputed, and settled by the client accepting the freelancer's 1.5 HYPE offer;
- both claimed (freelancer 2.475 HYPE after the 1% fee, client 0.5), and the freelancer's wallet page showed the record;
- a second deal was opened and cancelled before acceptance, and the client claimed the HYPE back;
- no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `FEE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <hire>`.
3. **Fill in `web/src/config/site.ts`** (`hire`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $HIRE**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $HIRE launches**: set `addresses.token`.
