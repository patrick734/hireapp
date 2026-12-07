// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title Hire
 * @notice Escrow for freelance work, paid in HYPE, milestone by milestone.
 *
 *         A client funds a deal for a named freelancer: a title, the terms, a deadline, a review time and one or more
 *         milestones, each with its share of the HYPE. Until the freelancer accepts, the client can cancel and take it
 *         all back. Once accepted, the freelancer marks each milestone delivered; the client then has the review time to
 *         release it or dispute it. If the client does neither, anyone can release it to the freelancer, so a finished
 *         milestone can't be held hostage. A milestone never delivered by the deadline can be refunded to the client.
 *
 *         A dispute is settled by the deal's arbiter (if the deal has one), who decides how the milestone is split and
 *         earns `arbiterBps` of it; or by both sides agreeing on a split; or, if neither happens within
 *         `DISPUTE_TIMEOUT`, it is split in half. The freelancer can refund a milestone and the client can release one at
 *         any time.
 *
 *         The fee (`feeBps`, 1% at launch, at most 3%) is taken only from HYPE paid to the freelancer; refunds and the
 *         arbiter's cut are never charged. Payouts are credited and pulled with `claim`, so no one can block a step by
 *         refusing HYPE. The owner can change only the fee.
 */
contract Hire is Ownable2Step, ReentrancyGuard {
    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 300;
    uint16 public constant MAX_ARBITER_BPS = 1000;
    uint256 public constant MAX_MILESTONES = 20;
    uint256 public constant MAX_TITLE = 100;
    uint256 public constant MAX_TERMS = 1000;
    uint256 public constant MAX_NOTE = 300;
    uint256 public constant MIN_WINDOW = 1 hours;
    uint256 public constant MAX_ACCEPT_WINDOW = 30 days;
    uint256 public constant MIN_REVIEW = 1 days;
    uint256 public constant MAX_REVIEW = 30 days;
    uint256 public constant MAX_DEADLINE = 365 days;
    uint256 public constant DISPUTE_TIMEOUT = 60 days;

    enum Stage {
        Funded, // waiting for delivery
        Delivered, // the freelancer says it's done; the client is reviewing
        Disputed, // the client disputed the delivery
        Released, // paid to the freelancer
        Refunded, // paid back to the client
        Split // a dispute ended in a split
    }

    struct Milestone {
        uint128 amount;
        uint40 deliveredAt;
        uint40 disputedAt;
        Stage stage;
        uint128 toFreelancer; // what the freelancer got once it's settled (before the fee)
    }

    struct Deal {
        address client;
        address freelancer;
        address arbiter; // zero = no arbiter: disputes settle by agreement or time out to a half split
        uint16 arbiterBps;
        uint40 createdAt;
        uint40 acceptBy;
        uint40 acceptedAt; // zero until accepted
        uint40 deadline;
        uint32 reviewTime;
        bool cancelled;
        string title;
        string terms;
        Milestone[] milestones;
    }

    /// What a client sends to open a deal.
    struct NewDeal {
        address freelancer;
        address arbiter;
        uint16 arbiterBps;
        uint40 acceptBy;
        uint40 deadline;
        uint32 reviewTime;
        string title;
        string terms;
        uint128[] amounts;
    }

    /// A wallet's record as a freelancer.
    struct Record {
        uint32 released; // milestones paid in full
        uint32 refunded; // milestones paid back to the client
        uint32 disputed; // milestones the client disputed
        uint128 earned; // HYPE received, after the fee
    }

    address payable public immutable feeVault;
    uint16 public feeBps;

    Deal[] private _deals;
    mapping(address wallet => uint256[]) private _byWallet; // deals the wallet is client, freelancer or arbiter of
    mapping(address wallet => Record) public records;
    /// Split offers on a disputed milestone: who offered, and how much of it for the freelancer.
    mapping(uint256 id => mapping(uint256 i => address)) public offerBy;
    mapping(uint256 id => mapping(uint256 i => uint256)) public offerAmount;

    mapping(address wallet => uint256) public owed;
    uint256 public totalEscrowed;
    uint256 public totalPaid;

    event Opened(uint256 indexed id, address indexed client, address indexed freelancer, address arbiter, uint256 total, string title);
    event Accepted(uint256 indexed id);
    event Cancelled(uint256 indexed id, uint256 refund);
    event Delivered(uint256 indexed id, uint256 indexed i, string note);
    event Disputed(uint256 indexed id, uint256 indexed i);
    event Offered(uint256 indexed id, uint256 indexed i, address indexed by, uint256 toFreelancer);
    event Settled(uint256 indexed id, uint256 indexed i, Stage stage, uint256 toFreelancer, uint256 toClient, uint256 toArbiter, uint256 fee);
    event Claimed(address indexed wallet, uint256 amount);
    event FeeSet(uint16 feeBps);

    error InvalidConfig();
    error BadDeal();
    error BadTerms();
    error WrongStage();
    error NotAllowed();
    error TooEarly();
    error TooLate();
    error NothingOwed();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint16 feeBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _setFee(feeBps_);
    }

    // ---------------------------------------------------------------- client

    /// @notice Opens a deal: send exactly the sum of `d.amounts`. The freelancer must accept by `d.acceptBy`.
    function open(NewDeal calldata d) external payable nonReentrant returns (uint256 id) {
        uint256 n = d.amounts.length;
        if (n == 0 || n > MAX_MILESTONES) revert BadTerms();
        if (d.freelancer == address(0) || d.freelancer == msg.sender) revert BadTerms();
        if (d.arbiter != address(0) && (d.arbiter == msg.sender || d.arbiter == d.freelancer)) revert BadTerms();
        if (d.arbiterBps > MAX_ARBITER_BPS || (d.arbiter == address(0) && d.arbiterBps != 0)) revert BadTerms();
        if (d.acceptBy < block.timestamp + MIN_WINDOW || d.acceptBy > block.timestamp + MAX_ACCEPT_WINDOW) revert BadTerms();
        if (d.deadline <= d.acceptBy || d.deadline > block.timestamp + MAX_DEADLINE) revert BadTerms();
        if (d.reviewTime < MIN_REVIEW || d.reviewTime > MAX_REVIEW) revert BadTerms();
        if (bytes(d.title).length == 0 || bytes(d.title).length > MAX_TITLE || bytes(d.terms).length > MAX_TERMS) revert BadTerms();

        id = _deals.length;
        Deal storage deal = _deals.push();
        deal.client = msg.sender;
        deal.freelancer = d.freelancer;
        deal.arbiter = d.arbiter;
        deal.arbiterBps = d.arbiterBps;
        deal.createdAt = uint40(block.timestamp);
        deal.acceptBy = d.acceptBy;
        deal.deadline = d.deadline;
        deal.reviewTime = d.reviewTime;
        deal.title = d.title;
        deal.terms = d.terms;
        uint256 total;
        for (uint256 i; i < n; ++i) {
            if (d.amounts[i] == 0) revert BadTerms();
            total += d.amounts[i];
            deal.milestones.push(Milestone({amount: d.amounts[i], deliveredAt: 0, disputedAt: 0, stage: Stage.Funded, toFreelancer: 0}));
        }
        if (msg.value != total) revert BadTerms();
        totalEscrowed += total;
        _byWallet[msg.sender].push(id);
        _byWallet[d.freelancer].push(id);
        if (d.arbiter != address(0)) _byWallet[d.arbiter].push(id);
        emit Opened(id, msg.sender, d.freelancer, d.arbiter, total, d.title);
    }

    /// @notice The client takes everything back from a deal the freelancer hasn't accepted.
    function cancel(uint256 id) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.client) revert NotAllowed();
        if (deal.acceptedAt != 0 || deal.cancelled) revert WrongStage();
        deal.cancelled = true;
        uint256 back;
        for (uint256 i; i < deal.milestones.length; ++i) {
            Milestone storage m = deal.milestones[i];
            m.stage = Stage.Refunded;
            back += m.amount;
        }
        owed[deal.client] += back;
        emit Cancelled(id, back);
    }

    /// @notice The client pays milestone `i` to the freelancer, delivered or not.
    function release(uint256 id, uint256 i) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.client) revert NotAllowed();
        Milestone storage m = _open(deal, i);
        if (deal.acceptedAt == 0) revert WrongStage();
        _settle(id, deal, i, m, Stage.Released, m.amount, 0);
    }

    /// @notice The client disputes milestone `i` during its review time.
    function dispute(uint256 id, uint256 i) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.client) revert NotAllowed();
        Milestone storage m = _milestone(deal, i);
        if (m.stage != Stage.Delivered) revert WrongStage();
        if (block.timestamp >= uint256(m.deliveredAt) + deal.reviewTime) revert TooLate();
        m.stage = Stage.Disputed;
        m.disputedAt = uint40(block.timestamp);
        records[deal.freelancer].disputed += 1;
        emit Disputed(id, i);
    }

    /// @notice After the deadline, the client takes back milestone `i` if it was never delivered.
    function refundLate(uint256 id, uint256 i) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.client) revert NotAllowed();
        Milestone storage m = _milestone(deal, i);
        if (m.stage != Stage.Funded) revert WrongStage();
        if (block.timestamp <= deal.deadline) revert TooEarly();
        _settle(id, deal, i, m, Stage.Refunded, 0, 0);
    }

    // ------------------------------------------------------------ freelancer

    /// @notice The freelancer takes the deal on. Only before `acceptBy`.
    function accept(uint256 id) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.freelancer) revert NotAllowed();
        if (deal.acceptedAt != 0 || deal.cancelled) revert WrongStage();
        if (block.timestamp >= deal.acceptBy) revert TooLate();
        deal.acceptedAt = uint40(block.timestamp);
        emit Accepted(id);
    }

    /// @notice The freelancer marks milestone `i` done, with a note (a link to the work, say). The review time starts.
    function deliver(uint256 id, uint256 i, string calldata note) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.freelancer) revert NotAllowed();
        if (deal.acceptedAt == 0) revert WrongStage();
        if (bytes(note).length > MAX_NOTE) revert BadTerms();
        Milestone storage m = _milestone(deal, i);
        if (m.stage != Stage.Funded) revert WrongStage();
        m.stage = Stage.Delivered;
        m.deliveredAt = uint40(block.timestamp);
        emit Delivered(id, i, note);
    }

    /// @notice The freelancer gives milestone `i` back to the client.
    function refund(uint256 id, uint256 i) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.freelancer) revert NotAllowed();
        Milestone storage m = _open(deal, i);
        _settle(id, deal, i, m, Stage.Refunded, 0, 0);
    }

    // ---------------------------------------------------------------- anyone

    /// @notice Pays a delivered milestone to the freelancer once its review time has passed with no dispute.
    function autoRelease(uint256 id, uint256 i) external nonReentrant {
        Deal storage deal = _get(id);
        Milestone storage m = _milestone(deal, i);
        if (m.stage != Stage.Delivered) revert WrongStage();
        if (block.timestamp < uint256(m.deliveredAt) + deal.reviewTime) revert TooEarly();
        _settle(id, deal, i, m, Stage.Released, m.amount, 0);
    }

    /// @notice Splits a dispute in half once `DISPUTE_TIMEOUT` has passed without a decision or an agreement.
    function timeOut(uint256 id, uint256 i) external nonReentrant {
        Deal storage deal = _get(id);
        Milestone storage m = _milestone(deal, i);
        if (m.stage != Stage.Disputed) revert WrongStage();
        if (block.timestamp < uint256(m.disputedAt) + DISPUTE_TIMEOUT) revert TooEarly();
        _settle(id, deal, i, m, Stage.Split, m.amount / 2, 0);
    }

    /// @notice Sends `wallet` the HYPE it's owed. Anyone can call it; the HYPE only goes to `wallet`.
    function claim(address wallet) external nonReentrant returns (uint256 amount) {
        amount = owed[wallet];
        if (amount == 0) revert NothingOwed();
        owed[wallet] = 0;
        emit Claimed(wallet, amount);
        (bool ok,) = wallet.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ------------------------------------------------------------- disputes

    /// @notice The arbiter settles disputed milestone `i`: `toFreelancer` of what's left after their cut goes to the
    ///         freelancer and the rest to the client.
    function decide(uint256 id, uint256 i, uint256 toFreelancer) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.arbiter || deal.arbiter == address(0)) revert NotAllowed();
        Milestone storage m = _milestone(deal, i);
        if (m.stage != Stage.Disputed) revert WrongStage();
        uint256 cut = (uint256(m.amount) * deal.arbiterBps) / BPS;
        if (toFreelancer > m.amount - cut) revert BadTerms();
        _settle(id, deal, i, m, Stage.Split, toFreelancer, cut);
    }

    /// @notice Client or freelancer offers to settle disputed milestone `i` with `toFreelancer` going to the freelancer.
    ///         If the other side already offered the same split, it's settled now.
    function offer(uint256 id, uint256 i, uint256 toFreelancer) external nonReentrant {
        Deal storage deal = _get(id);
        if (msg.sender != deal.client && msg.sender != deal.freelancer) revert NotAllowed();
        Milestone storage m = _milestone(deal, i);
        if (m.stage != Stage.Disputed) revert WrongStage();
        if (toFreelancer > m.amount) revert BadTerms();
        address by = offerBy[id][i];
        if (by != address(0) && by != msg.sender && offerAmount[id][i] == toFreelancer) {
            _settle(id, deal, i, m, Stage.Split, toFreelancer, 0);
            return;
        }
        offerBy[id][i] = msg.sender;
        offerAmount[id][i] = toFreelancer;
        emit Offered(id, i, msg.sender, toFreelancer);
    }

    // ------------------------------------------------------------------ views

    function dealCount() external view returns (uint256) {
        return _deals.length;
    }

    function getDeal(uint256 id) external view returns (Deal memory) {
        return _get(id);
    }

    function getDeals(uint256[] calldata ids) external view returns (Deal[] memory out) {
        out = new Deal[](ids.length);
        for (uint256 k; k < ids.length; ++k) out[k] = _get(ids[k]);
    }

    /// @notice Every deal `wallet` is the client, freelancer or arbiter of.
    function dealsOf(address wallet) external view returns (uint256[] memory) {
        return _byWallet[wallet];
    }

    // ------------------------------------------------------------------ owner

    /// @notice Changes the fee on HYPE paid to freelancers (at most 3%).
    function setFee(uint16 feeBps_) external onlyOwner {
        _setFee(feeBps_);
    }

    // --------------------------------------------------------------- internal

    function _setFee(uint16 feeBps_) private {
        if (feeBps_ > MAX_FEE_BPS) revert InvalidConfig();
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }

    function _get(uint256 id) private view returns (Deal storage) {
        if (id >= _deals.length) revert BadDeal();
        return _deals[id];
    }

    function _milestone(Deal storage deal, uint256 i) private view returns (Milestone storage) {
        if (i >= deal.milestones.length) revert BadDeal();
        return deal.milestones[i];
    }

    /// A milestone that hasn't been paid out yet.
    function _open(Deal storage deal, uint256 i) private view returns (Milestone storage m) {
        m = _milestone(deal, i);
        if (m.stage != Stage.Funded && m.stage != Stage.Delivered && m.stage != Stage.Disputed) revert WrongStage();
    }

    /// Pays out milestone `i`: `toFreelancer` (less the fee) to the freelancer, `cut` to the arbiter, the rest to the client.
    function _settle(uint256 id, Deal storage deal, uint256 i, Milestone storage m, Stage stage, uint256 toFreelancer, uint256 cut) private {
        uint256 amount = m.amount;
        uint256 toClient = amount - toFreelancer - cut;
        uint256 fee = (toFreelancer * feeBps) / BPS;
        m.stage = stage;
        m.toFreelancer = uint128(toFreelancer);
        delete offerBy[id][i];
        delete offerAmount[id][i];

        Record storage r = records[deal.freelancer];
        if (stage == Stage.Released) r.released += 1;
        else if (stage == Stage.Refunded) r.refunded += 1;
        r.earned += uint128(toFreelancer - fee);
        totalPaid += toFreelancer - fee;

        if (toFreelancer != fee) owed[deal.freelancer] += toFreelancer - fee;
        if (toClient != 0) owed[deal.client] += toClient;
        if (cut != 0) owed[deal.arbiter] += cut;
        emit Settled(id, i, stage, toFreelancer, toClient, cut, fee);
        if (fee != 0) {
            (bool ok,) = feeVault.call{value: fee}("");
            if (!ok) revert TransferFailed();
        }
    }
}
