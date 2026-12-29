import Group from '../models/Group.js';
import AppError from '../utils/AppError.js';
import { sendResponse } from '../utils/response.js';
import { isValidObjectId } from '../validators/groupValidators.js';
import { extractExpenseWithGemini } from '../services/geminiExpenseParser.js';
import { buildExpenseDraft } from '../services/expenseDraftService.js';

const USER_SAFE_PROJECTION = 'name email avatar';
const MAX_INPUT_LENGTH = 1000;
const MIN_INPUT_LENGTH = 3;

const sanitizeInputText = (raw) => {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim();
};

const formatGroupForAI = (group) => ({
  id: group._id ? group._id.toString() : group.id,
  name: group.name,
  color: group.color ?? '#e3f0ff',
  illustration: group.illustration ?? 'blue',
  members: Array.isArray(group.members)
    ? group.members
        .filter(Boolean)
        .map((m) => ({
          id: m._id ? m._id.toString() : m.id,
          name: m.name || 'Unknown Member',
          email: m.email || '',
          avatar: m.avatar ?? null,
        }))
    : [],
});

/**
 * Factory for POST /api/ai/parse-expense handler so tests can inject a mocked parser.
 * NOTE: This endpoint NEVER persists an Expense document. It only returns a validated draft.
 */
export const createParseExpenseHandler = ({
  aiParser = extractExpenseWithGemini,
  loadGroups = (userId) =>
    Group.find({ members: userId })
      .populate('members', USER_SAFE_PROJECTION)
      .sort({ updatedAt: -1 })
      .lean(),
  now = () => new Date(),
} = {}) => {
  return async (req, res) => {
    const rawInput = sanitizeInputText(req.body?.input);
    const clarificationAnswer = sanitizeInputText(req.body?.clarificationAnswer);
    const requestedGroupId =
      typeof req.body?.groupId === 'string' && req.body.groupId.trim()
        ? req.body.groupId.trim()
        : null;

    if (!rawInput) {
      throw new AppError('Please describe your expense in plain English.', 400);
    }

    if (rawInput.length < MIN_INPUT_LENGTH) {
      throw new AppError('Expense description is too short to understand.', 400);
    }

    if (rawInput.length > MAX_INPUT_LENGTH) {
      throw new AppError(
        `Expense description must be at most ${MAX_INPUT_LENGTH} characters.`,
        400
      );
    }

    if (clarificationAnswer.length > MAX_INPUT_LENGTH) {
      throw new AppError(
        `Clarification answer must be at most ${MAX_INPUT_LENGTH} characters.`,
        400
      );
    }

    if (requestedGroupId && !isValidObjectId(requestedGroupId)) {
      throw new AppError('Invalid group ID.', 400);
    }

    const userGroupsRaw = await loadGroups(req.userId);
    const userGroups = userGroupsRaw.map(formatGroupForAI);

    if (requestedGroupId) {
      const hasAccess = userGroups.some((g) => g.id === requestedGroupId);
      if (!hasAccess) {
        throw new AppError(
          'You do not have permission to add expenses to this group.',
          403
        );
      }
    }

    const combinedInput = clarificationAnswer
      ? `${rawInput}\nAdditional clarification from user: ${clarificationAnswer}`
      : rawInput;

    const referenceDate = now();

    const rawExtraction = await aiParser({
      input: combinedInput,
      currentUser: req.user,
      groups: requestedGroupId
        ? userGroups.filter((g) => g.id === requestedGroupId)
        : userGroups,
      referenceDate,
    });

    const result = buildExpenseDraft({
      rawExtraction,
      currentUser: req.user,
      groups: userGroups,
      requestedGroupId,
      referenceDate,
    });

    return sendResponse(res, 200, {
      success: true,
      message: result.needsClarification
        ? 'Splitly needs a little more info before adding this expense.'
        : 'Expense understood! Review and confirm to save.',
      data: result,
    });
  };
};

export const parseExpenseWithAI = createParseExpenseHandler();
