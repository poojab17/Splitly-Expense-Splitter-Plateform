import { EXPENSE_CATEGORIES } from '../models/Expense.js';
import {
  SPLIT_TYPES,
  computeSplits,
  normalizeSplitType,
} from '../utils/splitCalculator.js';

const SUPPORTED_CURRENCIES = ['INR'];

const CATEGORY_ALIASES = {
  dining: 'food',
  restaurant: 'food',
  dinner: 'food',
  lunch: 'food',
  breakfast: 'food',
  coffee: 'food',
  snacks: 'food',
  pizza: 'food',
  meal: 'food',
  grocery: 'groceries',
  cab: 'travel',
  uber: 'travel',
  ola: 'travel',
  taxi: 'travel',
  fuel: 'travel',
  petrol: 'travel',
  hotel: 'travel',
  trip: 'travel',
  flight: 'travel',
  electricity: 'utilities',
  wifi: 'utilities',
  internet: 'utilities',
  bill: 'utilities',
  bills: 'utilities',
  movie: 'entertainment',
  movies: 'entertainment',
  medicine: 'health',
  medical: 'health',
  clothes: 'shopping',
};

const normalizeText = (value) => (typeof value === 'string' ? value.trim() : '');
const lowerText = (value) => normalizeText(value).toLowerCase();

const formatDateISO = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const isValidISODate = (dateStr) => {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return false;
  }
  const [year, month, day] = dateStr.trim().split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

const rupeesToPaiseExact = (rawAmount) => {
  if (rawAmount === undefined || rawAmount === null || rawAmount === '') {
    return null;
  }
  const numeric = Number(rawAmount);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return null;
  }
  const paise = Math.round(numeric * 100);
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
};

const normalizeCategory = (rawCategory, assumptions) => {
  const cleaned = lowerText(rawCategory);
  if (!cleaned) {
    assumptions.push('Category defaulted to Other.');
    return 'other';
  }
  if (EXPENSE_CATEGORIES.includes(cleaned)) {
    return cleaned;
  }
  const matchedAlias = CATEGORY_ALIASES[cleaned];
  if (matchedAlias) {
    return matchedAlias;
  }
  for (const [alias, target] of Object.entries(CATEGORY_ALIASES)) {
    if (cleaned.includes(alias)) {
      return target;
    }
  }
  for (const category of EXPENSE_CATEGORIES) {
    if (cleaned.includes(category)) {
      return category;
    }
  }
  assumptions.push(`Category "${rawCategory}" mapped to Other.`);
  return 'other';
};

const toSafeMember = (member) => ({
  id: member.id ? member.id.toString() : member._id.toString(),
  name: member.name || 'Unknown Member',
  email: member.email || '',
  avatar: member.avatar ?? null,
});

const dedupeMembers = (members = []) => {
  const map = new Map();
  for (const raw of members) {
    if (!raw) continue;
    const m = toSafeMember(raw);
    if (!map.has(m.id)) {
      map.set(m.id, m);
    }
  }
  return Array.from(map.values());
};

const isCurrentUserReference = (ref) => {
  if (!ref || typeof ref !== 'object') return false;
  if (ref.type === 'current_user') return true;
  const n = lowerText(ref.name);
  return n === 'me' || n === 'i' || n === 'myself' || n === 'current user';
};

const findMatchingMembers = (nameQuery, candidateMembers) => {
  const target = lowerText(nameQuery);
  if (!target) return [];

  // 1. Exact email match
  const exactEmail = candidateMembers.filter((m) => lowerText(m.email) === target);
  if (exactEmail.length > 0) return exactEmail;

  // 2. Exact full name match
  const exactName = candidateMembers.filter((m) => lowerText(m.name) === target);
  if (exactName.length > 0) return exactName;

  // 3. First name exact match
  const firstNameMatches = candidateMembers.filter((m) => {
    const firstName = lowerText(m.name).split(/\s+/)[0];
    return firstName === target;
  });
  if (firstNameMatches.length > 0) return firstNameMatches;

  // 4. Partial substring match
  return candidateMembers.filter((m) => lowerText(m.name).includes(target));
};

const resolveGroup = ({ requestedGroupId, extractedGroupName, groups, questions, assumptions, ambiguousMatches }) => {
  if (requestedGroupId) {
    const found = groups.find((g) => g.id === requestedGroupId);
    if (found) {
      return found;
    }
    return null;
  }

  const groupQuery = lowerText(extractedGroupName);
  if (groupQuery) {
    const exact = groups.filter((g) => lowerText(g.name) === groupQuery);
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) {
      ambiguousMatches.group = exact.map((g) => ({ id: g.id, name: g.name }));
      questions.push(
        `Multiple groups match "${extractedGroupName}": ${exact.map((g) => g.name).join(', ')}. Which one should I use?`
      );
      return null;
    }

    const partial = groups.filter((g) => lowerText(g.name).includes(groupQuery));
    if (partial.length === 1) {
      assumptions.push(`Matched group "${extractedGroupName}" to "${partial[0].name}".`);
      return partial[0];
    }
    if (partial.length > 1) {
      ambiguousMatches.group = partial.map((g) => ({ id: g.id, name: g.name }));
      questions.push(
        `Which group did you mean: ${partial.map((g) => g.name).join(', ')}?`
      );
      return null;
    }

    questions.push(
      `I couldn't find a group named "${extractedGroupName}" that you belong to. Please choose one of your groups.`
    );
    return null;
  }

  if (groups.length === 1) {
    assumptions.push(`Selected your only group "${groups[0].name}".`);
    return groups[0];
  }

  if (groups.length === 0) {
    questions.push('You do not belong to any group yet. Create a group first to add shared expenses.');
    return null;
  }

  questions.push('Which group should I add this expense to?');
  return null;
};

const resolveMemberReference = ({
  ref,
  currentUser,
  candidateMembers,
  roleLabel,
  questions,
  ambiguousMatches,
}) => {
  if (!ref || typeof ref !== 'object') {
    return { member: null, ambiguous: false, unknown: true };
  }

  if (isCurrentUserReference(ref)) {
    const safeCurrent = toSafeMember(currentUser);
    const inGroup = candidateMembers.find((m) => m.id === safeCurrent.id);
    if (inGroup) {
      return { member: inGroup, ambiguous: false, unknown: false };
    }
    return { member: safeCurrent, ambiguous: false, unknown: false, outsideGroup: true };
  }

  const refName = normalizeText(ref.name);
  if (!refName) {
    return { member: null, ambiguous: false, unknown: true };
  }

  const matches = findMatchingMembers(refName, candidateMembers);
  if (matches.length === 1) {
    return { member: matches[0], ambiguous: false, unknown: false };
  }

  if (matches.length > 1) {
    const options = matches.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
    }));
    ambiguousMatches[refName] = options;
    const labels = matches.map((m) => (m.email ? `${m.name} (${m.email})` : m.name));
    questions.push(
      `There are multiple members named "${refName}" for ${roleLabel}: ${labels.join(', ')}. Which one did you mean?`
    );
    return { member: null, ambiguous: true, unknown: false };
  }

  questions.push(
    `I couldn't find "${refName}" in the selected group. Please add them to the group or clarify who you meant.`
  );
  return { member: null, ambiguous: false, unknown: true };
};

/**
 * Validates raw AI extraction JSON independently, resolves real Splitly user/group IDs,
 * computes exact integer-paise shares using Splitly's trusted splitCalculator,
 * and returns either a validated ready-to-confirm draft or clear clarification prompts.
 */
export const buildExpenseDraft = ({
  rawExtraction,
  currentUser,
  groups = [],
  requestedGroupId = null,
  referenceDate = new Date(),
}) => {
  if (!rawExtraction || typeof rawExtraction !== 'object' || Array.isArray(rawExtraction)) {
    throw new Error('Invalid AI extraction payload: expected an object.');
  }

  const safeCurrentUser = toSafeMember(currentUser);
  const safeGroups = groups.map((g) => ({
    id: g.id ? g.id.toString() : g._id.toString(),
    name: g.name,
    color: g.color ?? '#e3f0ff',
    illustration: g.illustration ?? 'blue',
    members: dedupeMembers(g.members || []),
  }));

  const questions = Array.isArray(rawExtraction.clarificationQuestions)
    ? rawExtraction.clarificationQuestions
        .filter((q) => typeof q === 'string' && q.trim())
        .map((q) => q.trim())
    : [];
  const assumptions = Array.isArray(rawExtraction.assumptions)
    ? rawExtraction.assumptions
        .filter((a) => typeof a === 'string' && a.trim())
        .map((a) => a.trim())
    : [];
  const validationErrors = [];
  const ambiguousMatches = {};

  // 1. Description validation
  const description = normalizeText(rawExtraction.description);
  if (!description || description.length < 2) {
    validationErrors.push('Expense description is required (at least 2 characters).');
    if (!questions.some((q) => q.toLowerCase().includes('what') || q.toLowerCase().includes('description'))) {
      questions.push('What was this expense for?');
    }
  } else if (description.length > 120) {
    validationErrors.push('Expense description must be at most 120 characters.');
  }

  // 2. Amount validation (converted to integer paise)
  const amountPaise = rupeesToPaiseExact(rawExtraction.amount);
  if (amountPaise === null) {
    validationErrors.push('Expense amount must be a positive number.');
    if (!questions.some((q) => q.toLowerCase().includes('amount') || q.toLowerCase().includes('how much'))) {
      questions.push('How much was the expense?');
    }
  }

  // 3. Currency validation
  const rawCurrency = normalizeText(rawExtraction.currency).toUpperCase() || 'INR';
  let currency = 'INR';
  if (!SUPPORTED_CURRENCIES.includes(rawCurrency)) {
    validationErrors.push(
      `Unsupported currency "${rawCurrency}". Splitly currently supports: ${SUPPORTED_CURRENCIES.join(', ')}.`
    );
    currency = rawCurrency;
  }

  // 4. Date validation (uses backend current date if missing)
  let expenseDate = formatDateISO(referenceDate);
  if (rawExtraction.expenseDate) {
    if (isValidISODate(rawExtraction.expenseDate)) {
      expenseDate = rawExtraction.expenseDate.trim();
    } else {
      validationErrors.push(`Invalid expense date "${rawExtraction.expenseDate}".`);
      questions.push('What date did this expense happen?');
    }
  } else {
    assumptions.push(`Expense date defaulted to today (${expenseDate}).`);
  }

  // 5. Category normalization
  const category = normalizeCategory(rawExtraction.category, assumptions);

  // 6. Group resolution
  const resolvedGroup = resolveGroup({
    requestedGroupId,
    extractedGroupName: rawExtraction.groupName,
    groups: safeGroups,
    questions,
    assumptions,
    ambiguousMatches,
  });

  const candidateMembers = resolvedGroup
    ? resolvedGroup.members
    : dedupeMembers(safeGroups.flatMap((g) => g.members));

  // 7. Payer resolution
  let resolvedPayer = null;
  if (!rawExtraction.paidBy || rawExtraction.paidBy.type === 'unknown') {
    if (!questions.some((q) => q.toLowerCase().includes('who paid'))) {
      questions.push('Who paid for this expense?');
    }
  } else {
    const payerResult = resolveMemberReference({
      ref: rawExtraction.paidBy,
      currentUser: safeCurrentUser,
      candidateMembers,
      roleLabel: 'payer',
      questions,
      ambiguousMatches,
    });
    if (payerResult.member) {
      if (resolvedGroup && payerResult.outsideGroup) {
        validationErrors.push('The payer must be a member of the selected group.');
      } else {
        resolvedPayer = payerResult.member;
      }
    }
  }

  // 8. Participants resolution & deduplication
  const rawParticipants = Array.isArray(rawExtraction.participants)
    ? rawExtraction.participants
    : [];
  const rawCustomShares = Array.isArray(rawExtraction.customShares)
    ? rawExtraction.customShares
    : [];

  const participantMap = new Map();
  let hadDuplicates = false;

  const hasAllMembersToken = rawParticipants.some((p) => p?.type === 'all_members');
  if (hasAllMembersToken && resolvedGroup) {
    for (const member of resolvedGroup.members) {
      participantMap.set(member.id, member);
    }
    assumptions.push(`Included all ${resolvedGroup.members.length} members of "${resolvedGroup.name}".`);
  }

  const participantsToResolve = rawParticipants.filter((p) => p?.type !== 'all_members');
  for (const ref of participantsToResolve) {
    const res = resolveMemberReference({
      ref,
      currentUser: safeCurrentUser,
      candidateMembers,
      roleLabel: 'participants',
      questions,
      ambiguousMatches,
    });
    if (res.member) {
      if (resolvedGroup && res.outsideGroup) {
        validationErrors.push(`${res.member.name} is not a member of "${resolvedGroup.name}".`);
        continue;
      }
      if (participantMap.has(res.member.id)) {
        hadDuplicates = true;
      } else {
        participantMap.set(res.member.id, res.member);
      }
    }
  }

  // If custom shares were provided without full participants list, resolve them too
  if (rawCustomShares.length > 0 && participantMap.size === 0) {
    for (const cs of rawCustomShares) {
      const res = resolveMemberReference({
        ref: cs,
        currentUser: safeCurrentUser,
        candidateMembers,
        roleLabel: 'participants',
        questions,
        ambiguousMatches,
      });
      if (res.member && (!resolvedGroup || !res.outsideGroup)) {
        participantMap.set(res.member.id, res.member);
      }
    }
  }

  if (hadDuplicates) {
    assumptions.push('Duplicate participant entries were removed.');
  }

  const resolvedParticipants = Array.from(participantMap.values());
  if (resolvedParticipants.length === 0) {
    if (!questions.some((q) => q.toLowerCase().includes('share') || q.toLowerCase().includes('participant'))) {
      questions.push('Who should share this expense?');
    }
  }

  // 9. Split type validation & share calculation via trusted splitCalculator
  let splitType = normalizeSplitType(rawExtraction.splitType || 'equal');
  if (!SPLIT_TYPES.includes(splitType)) {
    validationErrors.push(
      `Unsupported split type "${rawExtraction.splitType}". Allowed: ${SPLIT_TYPES.join(', ')}.`
    );
    splitType = 'equal';
  }

  let shares = [];
  const canAttemptSplit =
    amountPaise !== null &&
    resolvedParticipants.length > 0 &&
    validationErrors.length === 0 &&
    questions.length === 0 &&
    resolvedGroup !== null &&
    resolvedPayer !== null;

  if (canAttemptSplit) {
    try {
      if (splitType === 'equal') {
        shares = computeSplits({
          splitType: 'equal',
          amountPaise,
          participants: resolvedParticipants.map((m) => ({ user: m.id })),
        });
      } else if (splitType === 'unequal' || splitType === 'custom') {
        // Map custom shares by resolved user ID
        const shareEntries = [];
        let remainderUserId = null;
        let knownSumPaise = 0;
        let shareResolutionFailed = false;

        for (const cs of rawCustomShares) {
          const res = resolveMemberReference({
            ref: cs,
            currentUser: safeCurrentUser,
            candidateMembers: resolvedParticipants,
            roleLabel: 'custom share',
            questions,
            ambiguousMatches,
          });
          if (!res.member) {
            shareResolutionFailed = true;
            continue;
          }

          if (cs.isRemainder || cs.amount === null || cs.amount === undefined) {
            if (remainderUserId !== null) {
              validationErrors.push('Only one participant can be assigned the remaining balance.');
              shareResolutionFailed = true;
            } else {
              remainderUserId = res.member.id;
            }
          } else {
            const sharePaise = rupeesToPaiseExact(cs.amount);
            if (sharePaise === null) {
              validationErrors.push(`Invalid custom share amount for ${res.member.name}.`);
              shareResolutionFailed = true;
            } else {
              knownSumPaise += sharePaise;
              shareEntries.push({ user: res.member.id, share: sharePaise });
            }
          }
        }

        if (!shareResolutionFailed) {
          if (remainderUserId) {
            const remainingPaise = amountPaise - knownSumPaise;
            if (remainingPaise < 0) {
              validationErrors.push(
                'Custom shares already exceed the total expense amount.'
              );
            } else {
              shareEntries.push({ user: remainderUserId, share: remainingPaise });
              assumptions.push('Calculated the remaining balance automatically.');
            }
          }

          if (validationErrors.length === 0) {
            if (shareEntries.length !== resolvedParticipants.length) {
              validationErrors.push(
                'Custom split must specify a share for every participant.'
              );
            } else {
              shares = computeSplits({
                splitType,
                amountPaise,
                participants: shareEntries,
              });
            }
          }
        }
      } else if (splitType === 'percentage') {
        const pctEntries = [];
        let pctFailed = false;

        for (const cs of rawCustomShares) {
          const res = resolveMemberReference({
            ref: cs,
            currentUser: safeCurrentUser,
            candidateMembers: resolvedParticipants,
            roleLabel: 'percentage split',
            questions,
            ambiguousMatches,
          });
          if (!res.member) {
            pctFailed = true;
            continue;
          }
          pctEntries.push({ user: res.member.id, percentage: cs.percentage });
        }

        if (!pctFailed) {
          if (pctEntries.length !== resolvedParticipants.length) {
            validationErrors.push(
              'Percentage split must specify a percentage for every participant.'
            );
          } else {
            shares = computeSplits({
              splitType: 'percentage',
              amountPaise,
              participants: pctEntries,
            });
          }
        }
      }
    } catch (err) {
      validationErrors.push(err.message || 'Could not compute expense split.');
    }
  }

  // Deduplicate clarification questions
  const uniqueQuestions = Array.from(new Set(questions));
  const uniqueValidationErrors = Array.from(new Set(validationErrors));
  const uniqueAssumptions = Array.from(new Set(assumptions));

  const needsClarification =
    Boolean(rawExtraction.needsClarification && uniqueQuestions.length > 0) ||
    uniqueQuestions.length > 0 ||
    uniqueValidationErrors.length > 0 ||
    !resolvedGroup ||
    !resolvedPayer ||
    resolvedParticipants.length === 0 ||
    amountPaise === null ||
    !description;

  const memberLookup = new Map(
    [...resolvedParticipants, ...(resolvedPayer ? [resolvedPayer] : [])].map((m) => [m.id, m])
  );

  const enrichedShares = shares.map((s) => ({
    ...s,
    member: memberLookup.get(s.user) || null,
  }));

  return {
    draft: {
      description: description || '',
      amount: amountPaise,
      currency,
      category,
      expenseDate,
      groupId: resolvedGroup ? resolvedGroup.id : null,
      groupName: resolvedGroup ? resolvedGroup.name : normalizeText(rawExtraction.groupName) || null,
      groupColor: resolvedGroup ? resolvedGroup.color : null,
      paidBy: resolvedPayer ? resolvedPayer.id : null,
      paidByDetails: resolvedPayer,
      participants: resolvedParticipants.map((m) => m.id),
      participantDetails: resolvedParticipants,
      splitType,
      shares: enrichedShares,
      notes: '',
    },
    needsClarification,
    clarificationQuestions: uniqueQuestions,
    assumptions: uniqueAssumptions,
    validationErrors: uniqueValidationErrors,
    ambiguousMatches,
  };
};
