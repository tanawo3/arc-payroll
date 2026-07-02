// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title InvoiceRegistry
 * @notice Stores invoice metadata on-chain. The invoiceId here is the same
 *         bytes32 used as memoId in Memo.memo() calls, creating a verifiable
 *         link between the on-chain record and the Arc Memo audit trail.
 */
contract InvoiceRegistry {

    enum Status { Pending, Paid, Cancelled }

    struct Invoice {
        address issuer;
        address payer;
        uint256 amount;       // USDC, 6 decimals
        uint256 dueDate;
        Status  status;
        string  description;  // e.g. "Payroll Nov 2025 - EMP-042"
    }

    // invoiceId (bytes32) => Invoice
    mapping(bytes32 => Invoice) public invoices;

    event InvoiceCreated(
        bytes32 indexed invoiceId,
        address indexed issuer,
        address indexed payer,
        uint256 amount,
        uint256 dueDate
    );
    event InvoiceMarkedPaid(bytes32 indexed invoiceId);
    event InvoiceCancelled(bytes32 indexed invoiceId);

    /**
     * @notice Create an invoice. The invoiceId is derived deterministically
     *         so the frontend can compute it before submitting the Memo tx.
     */
    function createInvoice(
        address payer,
        uint256 amount,
        uint256 dueDate,
        string calldata description
    ) external returns (bytes32 invoiceId) {
        invoiceId = keccak256(
            abi.encodePacked(msg.sender, payer, amount, dueDate, block.timestamp)
        );
        require(invoices[invoiceId].issuer == address(0), "ID collision");

        invoices[invoiceId] = Invoice({
            issuer:      msg.sender,
            payer:       payer,
            amount:      amount,
            dueDate:     dueDate,
            status:      Status.Pending,
            description: description
        });

        emit InvoiceCreated(invoiceId, msg.sender, payer, amount, dueDate);
    }

    function markPaid(bytes32 invoiceId) external {
        Invoice storage inv = invoices[invoiceId];
        require(msg.sender == inv.payer || msg.sender == inv.issuer, "Unauthorized");
        require(inv.status == Status.Pending, "Not pending");
        inv.status = Status.Paid;
        emit InvoiceMarkedPaid(invoiceId);
    }

    function cancel(bytes32 invoiceId) external {
        Invoice storage inv = invoices[invoiceId];
        require(msg.sender == inv.issuer, "Not issuer");
        inv.status = Status.Cancelled;
        emit InvoiceCancelled(invoiceId);
    }
}
