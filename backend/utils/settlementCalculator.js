import AppError from './AppError.js';

const toIdString = (value) => {
  if (!value) return '';
  if (typeof value === 'object' && value._id) return value._id.toString();
  if (typeof value === 'object' && value.id) return value.id.toString();
  return value.toString();
};

/**
 * Calculates authoritative per-member totals and net balances in integer paise.
 *
 * Formula per user:
 *   expenseNet = totalExpensePaid - totalExpenseShare
 *   settlementNet = totalSettlementsSent - totalSettlementsReceived
 *   netBalance = expenseNet + settlementNet
 *
 * Positive netBalance => creditor (is owed money).
 * Negative netBalance => debtor (owes money).
 * Invariant: sum(netBalance) === 0.
 */
export const calculateGroupBalances = ({ members = [], expenses = [], settlements = [] }) => {
  const ledger = new Map();

  const ensureEntry = (userRef) => {
    const id = toIdString(userRef);
    if (!id) return null;
    if (!ledger.has(id)) {
      ledger.set(id, {
        userId: id,
        user:
          typeof userRef === 'object' && (userRef._id || userRef.id)
            ? {
                id,
                name: userRef.name,
                email: userRef.email,
                avatar: userRef.avatar ?? null,
              }
            : { id },
        totalPaid: 0,
        totalShare: 0,
        totalSettlementsSent: 0,
        totalSettlementsReceived: 0,
        netBalance: 0,
      });
    }
    return ledger.get(id);
  };

  for (const member of members) {
    ensureEntry(member);
  }

  for (const expense of expenses) {
    const amount = Number(expense.amount);
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new AppError('Encountered invalid expense amount during balance calculation.', 500);
    }

    const payerEntry = ensureEntry(expense.paidBy);
    if (payerEntry) {
      payerEntry.totalPaid += amount;
    }

    const participants = Array.isArray(expense.participants) ? expense.participants : [];
    for (const participant of participants) {
      const share = Number(participant.share);
      if (!Number.isInteger(share) || share < 0) {
        throw new AppError('Encountered invalid participant share during balance calculation.', 500);
      }
      const participantEntry = ensureEntry(participant.user);
      if (participantEntry) {
        participantEntry.totalShare += share;
      }
    }
  }

  for (const settlement of settlements) {
    const amount = Number(settlement.amount);
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new AppError('Encountered invalid settlement amount during balance calculation.', 500);
    }

    const fromEntry = ensureEntry(settlement.fromUser);
    const toEntry = ensureEntry(settlement.toUser);

    if (fromEntry) fromEntry.totalSettlementsSent += amount;
    if (toEntry) toEntry.totalSettlementsReceived += amount;
  }

  const balances = Array.from(ledger.values()).map((entry) => {
    const netBalance =
      entry.totalPaid -
      entry.totalShare +
      entry.totalSettlementsSent -
      entry.totalSettlementsReceived;

    return {
      ...entry,
      netBalance,
      role: netBalance > 0 ? 'creditor' : netBalance < 0 ? 'debtor' : 'settled',
    };
  });

  // Deterministic order: highest creditor first, then deepest debtor
  balances.sort((a, b) => {
    if (b.netBalance !== a.netBalance) return b.netBalance - a.netBalance;
    return a.userId.localeCompare(b.userId);
  });

  return balances;
};

/**
 * Generates minimal suggested settlement transactions from net balances
 * using deterministic greedy matching (largest creditor paired with largest debtor).
 *
 * Accepts either full balance objects ({ userId, user, netBalance }) or
 * compact entries ({ userId, amount }).
 */
export const simplifyDebts = (balances = []) => {
  const creditors = [];
  const debtors = [];

  for (const entry of balances) {
    const net = Number(entry.netBalance ?? entry.amount ?? 0);
    if (!Number.isInteger(net)) {
      throw new AppError('Net balances must be integers in paise.', 500);
    }
    const userId = entry.userId || toIdString(entry.user);
    const user = entry.user || { id: userId };

    if (net > 0) {
      creditors.push({ userId, user, remaining: net });
    } else if (net < 0) {
      debtors.push({ userId, user, remaining: Math.abs(net) });
    }
  }

  const byLargestThenId = (a, b) => {
    if (b.remaining !== a.remaining) return b.remaining - a.remaining;
    return a.userId.localeCompare(b.userId);
  };

  creditors.sort(byLargestThenId);
  debtors.sort(byLargestThenId);

  const transactions = [];
  let cIdx = 0;
  let dIdx = 0;

  while (cIdx < creditors.length && dIdx < debtors.length) {
    const creditor = creditors[cIdx];
    const debtor = debtors[dIdx];
    const settledAmount = Math.min(creditor.remaining, debtor.remaining);

    if (settledAmount > 0) {
      transactions.push({
        from: debtor.user,
        fromUserId: debtor.userId,
        to: creditor.user,
        toUserId: creditor.userId,
        amount: settledAmount,
      });
      creditor.remaining -= settledAmount;
      debtor.remaining -= settledAmount;
    }

    if (creditor.remaining === 0) cIdx += 1;
    if (debtor.remaining === 0) dIdx += 1;
  }

  return transactions;
};

/**
 * Computes full group balance summary: member balances, creditors, debtors,
 * and simplified suggested settlement transactions.
 */
export const computeSettlementSummary = ({ members = [], expenses = [], settlements = [] }) => {
  const balances = calculateGroupBalances({ members, expenses, settlements });
  const creditors = balances.filter((b) => b.netBalance > 0);
  const debtors = balances.filter((b) => b.netBalance < 0);
  const suggestedSettlements = simplifyDebts(balances);

  const totalNet = balances.reduce((sum, b) => sum + b.netBalance, 0);
  const totalOutstandingPaise = creditors.reduce((sum, c) => sum + c.netBalance, 0);

  return {
    balances,
    creditors,
    debtors,
    suggestedSettlements,
    totalOutstandingPaise,
    isBalanced: totalNet === 0,
    isAllSettled: totalOutstandingPaise === 0,
  };
};

/**
 * Validates that a proposed settlement strictly reduces valid debt
 * and does not over-settle either the debtor or the creditor.
 */
export const validateSettlementAgainstBalances = ({
  balances,
  fromUserId,
  toUserId,
  amountPaise,
}) => {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new AppError('Settlement amount must be a positive integer in paise.', 400);
  }

  if (fromUserId === toUserId) {
    throw new AppError('You cannot settle a balance with yourself.', 400);
  }

  const fromEntry = balances.find((b) => b.userId === fromUserId);
  const toEntry = balances.find((b) => b.userId === toUserId);

  if (!fromEntry || !toEntry) {
    throw new AppError('Both users must be members of the group.', 400);
  }

  if (fromEntry.netBalance >= 0) {
    throw new AppError(
      'The selected payer does not owe any money in this group.',
      400
    );
  }

  if (toEntry.netBalance <= 0) {
    throw new AppError(
      'The selected receiver is not owed any money in this group.',
      400
    );
  }

  const debtorOwes = Math.abs(fromEntry.netBalance);
  if (amountPaise > debtorOwes) {
    throw new AppError(
      `Settlement amount (${amountPaise} paise) exceeds the payer's outstanding debt (${debtorOwes} paise).`,
      400
    );
  }

  if (amountPaise > toEntry.netBalance) {
    throw new AppError(
      `Settlement amount (${amountPaise} paise) exceeds what the receiver is owed (${toEntry.netBalance} paise).`,
      400
    );
  }
};
