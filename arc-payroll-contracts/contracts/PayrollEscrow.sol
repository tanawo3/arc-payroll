// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
}

/**
 * @title PayrollEscrow
 * @notice Escrow contract for payroll and B2B invoice settlement on Arc.
 *         Transaction Memos are attached by the EOA on the frontend via
 *         Memo.memo() — NOT called from within this contract.
 * @dev    Compatible with evmVersion: "paris" (no PUSH0).
 */
contract PayrollEscrow {

    // ─── State ────────────────────────────────────────────────────────────────

    address public immutable USDC;
    address public owner;

    struct PaymentRecord {
        address recipient;
        uint256 amount;
        uint256 releaseTime;   // 0 = immediate
        bool    released;
        bytes32 invoiceId;     // mirrors the memoId used in the Memo event
    }

    // employer => paymentId => PaymentRecord
    mapping(address => mapping(uint256 => PaymentRecord)) public payments;
    mapping(address => uint256) public paymentCount;

    // employer => token => escrowed balance
    mapping(address => mapping(address => uint256)) public escrowBalance;

    // ─── Events ───────────────────────────────────────────────────────────────

    event Deposited(address indexed employer, address indexed token, uint256 amount);
    event PaymentScheduled(
        address indexed employer,
        uint256 indexed paymentId,
        address recipient,
        uint256 amount,
        bytes32 invoiceId
    );
    event PaymentReleased(
        address indexed employer,
        uint256 indexed paymentId,
        address recipient,
        uint256 amount,
        bytes32 invoiceId
    );
    event BatchReleased(address indexed employer, uint256 count);

    // ─── Modifiers ────────────────────────────────────────────────────────────

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    // ─── Constructor ──────────────────────────────────────────────────────────

    constructor(address _usdc) {
        USDC  = _usdc;
        owner = msg.sender;
    }

    // ─── Employer: Deposit ────────────────────────────────────────────────────

    /**
     * @notice Employer deposits USDC into escrow.
     *         The employer must approve this contract first.
     * @param amount  Amount in USDC (6 decimals via ERC-20 interface).
     */
    function deposit(uint256 amount) external {
        require(amount > 0, "Zero amount");
        bool ok = IERC20(USDC).transferFrom(msg.sender, address(this), amount);
        require(ok, "Transfer failed");
        escrowBalance[msg.sender][USDC] += amount;
        emit Deposited(msg.sender, USDC, amount);
    }

    // ─── Employer: Schedule Payment ───────────────────────────────────────────

    /**
     * @notice Schedule a single payment (payroll or invoice).
     * @param recipient   Employee or vendor wallet.
     * @param amount      USDC amount (6 decimals).
     * @param releaseTime Unix timestamp; 0 = claimable immediately.
     * @param invoiceId   bytes32 identifier — MUST match the memoId used
     *                    when the employer calls Memo.memo() on the frontend.
     */
    function schedulePayment(
        address recipient,
        uint256 amount,
        uint256 releaseTime,
        bytes32 invoiceId
    ) external returns (uint256 paymentId) {
        require(escrowBalance[msg.sender][USDC] >= amount, "Insufficient escrow");
        escrowBalance[msg.sender][USDC] -= amount;

        paymentId = paymentCount[msg.sender]++;
        payments[msg.sender][paymentId] = PaymentRecord({
            recipient:   recipient,
            amount:      amount,
            releaseTime: releaseTime,
            released:    false,
            invoiceId:   invoiceId
        });

        emit PaymentScheduled(msg.sender, paymentId, recipient, amount, invoiceId);
    }

    // ─── Release: Single ──────────────────────────────────────────────────────

    /**
     * @notice Release a scheduled payment once the release time has passed.
     *         Anyone can call this (employer, recipient, or keeper).
     */
    function releasePayment(address employer, uint256 paymentId) external {
        PaymentRecord storage p = payments[employer][paymentId];
        require(!p.released, "Already released");
        require(p.releaseTime == 0 || block.timestamp >= p.releaseTime, "Too early");

        p.released = true;
        bool ok = IERC20(USDC).transfer(p.recipient, p.amount);
        require(ok, "Transfer failed");

        emit PaymentReleased(employer, paymentId, p.recipient, p.amount, p.invoiceId);
    }

    // ─── Release: Batch ───────────────────────────────────────────────────────

    /**
     * @notice Batch-release multiple scheduled payments in one tx.
     *         For memo-annotated batch payouts, the EOA calls Multicall3From
     *         on the frontend instead of this function.
     */
    function batchRelease(address employer, uint256[] calldata paymentIds) external {
        uint256 len = paymentIds.length;
        for (uint256 i = 0; i < len;) {
            PaymentRecord storage p = payments[employer][paymentIds[i]];
            if (!p.released && (p.releaseTime == 0 || block.timestamp >= p.releaseTime)) {
                p.released = true;
                IERC20(USDC).transfer(p.recipient, p.amount);
                emit PaymentReleased(employer, paymentIds[i], p.recipient, p.amount, p.invoiceId);
            }
            unchecked { ++i; }
        }
        emit BatchReleased(employer, len);
    }

    // ─── Employer: Withdraw Unused Escrow ─────────────────────────────────────

    function withdrawEscrow(uint256 amount) external {
        require(escrowBalance[msg.sender][USDC] >= amount, "Insufficient balance");
        escrowBalance[msg.sender][USDC] -= amount;
        IERC20(USDC).transfer(msg.sender, amount);
    }
}
