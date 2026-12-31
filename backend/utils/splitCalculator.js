import AppError from './AppError.js';

export const SPLIT_TYPES = ['equal', 'unequal', 'percentage', 'shares', 'custom'];
export const TOTAL_PERCENTAGE_BPS = 10000; // 100.00% in integer basis points (1% = 100 bps)

const SPLIT_TYPE_ALIASES = {
  exact: 'unequal',
};

export const normalizeSplitType = (rawType) => {
  if (typeof rawType !== 'string' || !rawType.trim()) {
    return 'equal';
  }
  const lowered = rawType.trim().toLowerCase();
  return SPLIT_TYPE_ALIASES[lowered] ?? lowered;
};

/**
 * Parses a percentage value (number or string, up to 2 decimal places) into integer basis points
 * without using floating-point multiplication (e.g., "33.33" -> 3333, 50 -> 5000).
 * Throws AppError if invalid, negative, > 100, or has more than 2 decimal places.
 */
export const parsePercentageToBps = (value) => {
  if (value === undefined || value === null || value === '') {
    throw new AppError('Each participant must have a valid percentage value.', 400);
  }

  const raw = typeof value === 'number' ? value.toString() : typeof value === 'string' ? value.trim() : '';
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new AppError(`Invalid percentage value: "${value}".`, 400);
  }

  if (raw.startsWith('-')) {
    throw new AppError('Participant percentage cannot be negative.', 400);
  }

  const [intPart, fracPart = ''] = raw.split('.');
  if (fracPart.length > 2) {
    throw new AppError(
      `Percentage "${raw}%" supports at most 2 decimal places.`,
      400
    );
  }

  const integerPercent = Number(intPart);
  const fractionalHundredths = Number(fracPart.padEnd(2, '0'));
  const bps = integerPercent * 100 + fractionalHundredths;

  if (!Number.isSafeInteger(bps) || bps < 0) {
    throw new AppError('Participant percentage must be non-negative.', 400);
  }

  if (bps > TOTAL_PERCENTAGE_BPS) {
    throw new AppError('Individual participant percentage cannot exceed 100%.', 400);
  }

  return bps;
};

const assertValidAmountPaise = (amountPaise) => {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new AppError('Expense amount must be a positive integer in paise.', 400);
  }
};

const assertParticipantsArray = (participants) => {
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new AppError('At least one participant is required.', 400);
  }
};

const assertUniqueParticipants = (participants) => {
  const seen = new Set();
  for (const participant of participants) {
    const uid = participant?.user?.toString();
    if (!uid) {
      throw new AppError('Each participant must include a valid user ID.', 400);
    }
    if (seen.has(uid)) {
      throw new AppError('Duplicate participants are not allowed.', 400);
    }
    seen.add(uid);
  }
};

/**
 * Verifies that every participant and the payer belong to the group.
 * Reusable across create and update expense flows.
 */
export const assertGroupMembershipForExpense = (group, paidBy, participants) => {
  const memberIds = new Set(
    (group.members || []).map((member) =>
      member?._id ? member._id.toString() : member.toString()
    )
  );

  if (!memberIds.has(paidBy.toString())) {
    throw new AppError('The selected payer must be a member of this group.', 400);
  }

  assertParticipantsArray(participants);
  for (const participant of participants) {
    const uid = participant?.user ? participant.user.toString() : participant?.toString();
    if (!uid || !memberIds.has(uid)) {
      throw new AppError('All participants must be members of this group.', 400);
    }
  }
};

/**
 * 1. Equal split:
 * Distributes amountPaise evenly across participants.
 * Remainder (amountPaise % count) is distributed 1 paise at a time to the first `remainder` participants.
 */
export const calculateEqualShares = (amountPaise, participants) => {
  assertValidAmountPaise(amountPaise);
  assertParticipantsArray(participants);

  const participantIds = participants.map((p) => (typeof p === 'string' ? p : p.user));
  assertUniqueParticipants(participantIds.map((user) => ({ user })));

  const count = participantIds.length;
  const baseShare = Math.floor(amountPaise / count);
  const remainder = amountPaise % count;

  return participantIds.map((user, index) => ({
    user: user.toString(),
    share: baseShare + (index < remainder ? 1 : 0),
  }));
};

/**
 * 2 & 4. Unequal / Custom amount split:
 * Each participant specifies an exact integer share in paise.
 * All shares must be non-negative integers and must sum exactly to amountPaise.
 */
export const calculateExactShares = (amountPaise, participants, label = 'Exact') => {
  assertValidAmountPaise(amountPaise);
  assertParticipantsArray(participants);
  assertUniqueParticipants(participants);

  let total = 0;
  const result = participants.map((participant) => {
    const share = participant.share;
    if (share === undefined || share === null || share === '') {
      throw new AppError(`${label} split requires a share amount for every participant.`, 400);
    }
    const numericShare = Number(share);
    if (!Number.isInteger(numericShare)) {
      throw new AppError('Participant share must be an integer in paise.', 400);
    }
    if (numericShare < 0) {
      throw new AppError('Participant share cannot be negative.', 400);
    }
    total += numericShare;
    return {
      user: participant.user.toString(),
      share: numericShare,
    };
  });

  if (total !== amountPaise) {
    const diff = amountPaise - total;
    throw new AppError(
      `${label} shares must sum exactly to the expense total (${amountPaise} paise). ` +
        `Got ${total} paise (${diff > 0 ? `${diff} paise short` : `${Math.abs(diff)} paise over`}).`,
      400
    );
  }

  return result;
};

/**
 * 3. Percentage split (Largest Remainder Method using pure BigInt integer math):
 * Percentages are converted to integer basis points (100% = 10,000 bps).
 * Remainder paise are distributed deterministically to the largest fractional remainders,
 * breaking ties by original participant order (index ASC).
 */
export const calculatePercentageShares = (amountPaise, participants) => {
  assertValidAmountPaise(amountPaise);
  assertParticipantsArray(participants);
  assertUniqueParticipants(participants);

  let totalBps = 0;
  const parsed = participants.map((participant, index) => {
    const rawPct =
      participant.percentageBps !== undefined && participant.percentage === undefined
        ? null
        : participant.percentage;

    let bps;
    if (rawPct !== null) {
      bps = parsePercentageToBps(rawPct);
    } else {
      const candidateBps = Number(participant.percentageBps);
      if (!Number.isInteger(candidateBps) || candidateBps < 0 || candidateBps > TOTAL_PERCENTAGE_BPS) {
        throw new AppError('Invalid participant percentage basis points.', 400);
      }
      bps = candidateBps;
    }

    totalBps += bps;
    return {
      user: participant.user.toString(),
      bps,
      index,
    };
  });

  if (totalBps !== TOTAL_PERCENTAGE_BPS) {
    const totalPct = (totalBps / 100).toFixed(2).replace(/\.00$/, '');
    throw new AppError(
      `Percentages must add up to exactly 100%. Currently adds up to ${totalPct}%.`,
      400
    );
  }

  const totalPaiseBig = BigInt(amountPaise);
  const bpsDenomBig = BigInt(TOTAL_PERCENTAGE_BPS);

  let distributed = 0;
  const allocations = parsed.map((entry) => {
    const numerator = totalPaiseBig * BigInt(entry.bps);
    const floorShare = Number(numerator / bpsDenomBig);
    const remainder = numerator % bpsDenomBig;
    distributed += floorShare;
    return {
      user: entry.user,
      percentageBps: entry.bps,
      share: floorShare,
      remainder,
      index: entry.index,
    };
  });

  const leftover = amountPaise - distributed;
  if (leftover > 0) {
    const sortedByRemainder = [...allocations].sort((a, b) => {
      if (b.remainder > a.remainder) return 1;
      if (b.remainder < a.remainder) return -1;
      return a.index - b.index;
    });

    for (let i = 0; i < leftover; i += 1) {
      sortedByRemainder[i].share += 1;
    }
  }

  return allocations.map(({ user, share, percentageBps }) => ({
    user,
    share,
    percentageBps,
  }));
};

/**
 * 4. Shares (ratio / weight) split (Largest Remainder Method using pure BigInt integer math):
 * Each participant specifies a positive integer share weight (e.g., 2, 1, 1).
 * Remainder paise are distributed deterministically to the largest fractional remainders,
 * breaking ties by original participant order (index ASC).
 */
export const calculateRatioShares = (amountPaise, participants) => {
  assertValidAmountPaise(amountPaise);
  assertParticipantsArray(participants);
  assertUniqueParticipants(participants);

  let totalWeight = 0n;
  const parsed = participants.map((participant, index) => {
    const raw = participant.sharesCount;
    if (raw === undefined || raw === null || raw === '' || typeof raw === 'boolean') {
      throw new AppError('Each participant must have a positive share count.', 400);
    }
    if (typeof raw === 'string' && !/^\d+$/.test(raw.trim())) {
      throw new AppError('Share counts must be positive whole numbers.', 400);
    }
    const weight = Number(raw);
    if (!Number.isSafeInteger(weight) || weight <= 0) {
      throw new AppError('Each participant share count must be a positive integer.', 400);
    }
    totalWeight += BigInt(weight);
    return {
      user: participant.user.toString(),
      weight,
      weightBig: BigInt(weight),
      index,
    };
  });

  if (totalWeight <= 0n) {
    throw new AppError('Total shares must be greater than zero.', 400);
  }

  const totalPaiseBig = BigInt(amountPaise);
  let distributed = 0;
  const allocations = parsed.map((entry) => {
    const numerator = totalPaiseBig * entry.weightBig;
    const floorShare = Number(numerator / totalWeight);
    const remainder = numerator % totalWeight;
    distributed += floorShare;
    return {
      user: entry.user,
      sharesCount: entry.weight,
      share: floorShare,
      remainder,
      index: entry.index,
    };
  });

  const leftover = amountPaise - distributed;
  if (leftover > 0) {
    const sortedByRemainder = [...allocations].sort((a, b) => {
      if (b.remainder > a.remainder) return 1;
      if (b.remainder < a.remainder) return -1;
      return a.index - b.index;
    });

    for (let i = 0; i < leftover; i += 1) {
      sortedByRemainder[i].share += 1;
    }
  }

  return allocations.map(({ user, share, sharesCount }) => ({
    user,
    share,
    sharesCount,
  }));
};

/**
 * Verifies post-condition invariant that computed shares always sum to total amount
 * and no share is negative or non-integer.
 */
export const verifySplitInvariant = (amountPaise, computedShares) => {
  if (!Array.isArray(computedShares) || computedShares.length === 0) {
    throw new AppError('Split calculation produced no participants.', 500);
  }

  let sum = 0;
  for (const item of computedShares) {
    if (!Number.isInteger(item.share) || item.share < 0) {
      throw new AppError('Split calculation produced an invalid share.', 500);
    }
    sum += item.share;
  }

  if (sum !== amountPaise) {
    throw new AppError(
      `Split calculation invariant failed: sum ${sum} !== total ${amountPaise}.`,
      500
    );
  }
};

/**
 * Main dispatcher for computing participant shares by splitType.
 */
export const computeSplits = ({ splitType, amountPaise, participants }) => {
  const normalizedType = normalizeSplitType(splitType);

  let computed;
  switch (normalizedType) {
    case 'equal':
      computed = calculateEqualShares(amountPaise, participants);
      break;
    case 'unequal':
      computed = calculateExactShares(amountPaise, participants, 'Unequal');
      break;
    case 'custom':
      computed = calculateExactShares(amountPaise, participants, 'Custom');
      break;
    case 'percentage':
      computed = calculatePercentageShares(amountPaise, participants);
      break;
    case 'shares':
      computed = calculateRatioShares(amountPaise, participants);
      break;
    default:
      throw new AppError(
        `Invalid split type "${splitType}". Allowed values: ${SPLIT_TYPES.join(', ')}.`,
        400
      );
  }

  verifySplitInvariant(amountPaise, computed);
  return computed;
};
