import Group from '../models/Group.js';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { sendResponse } from '../utils/response.js';
import { runWithOptionalTransaction } from '../utils/dbTransaction.js';
import { calculateGroupBalances } from '../utils/settlementCalculator.js';
import {
  isValidObjectId,
  validateAddMemberInput,
  validateCreateGroupInput,
  validateUpdateGroupInput,
} from '../validators/groupValidators.js';

const USER_SAFE_PROJECTION = 'name email avatar';

const populateGroup = (query) =>
  query
    .populate('createdBy', USER_SAFE_PROJECTION)
    .populate('members', USER_SAFE_PROJECTION);

const hasMember = (group, userId) =>
  group.members.some((member) => {
    const memberId = member?._id ? member._id.toString() : member.toString();
    return memberId === userId.toString();
  });

const isOwner = (group, userId) => {
  const ownerId = group.createdBy?._id ? group.createdBy._id.toString() : group.createdBy.toString();
  return ownerId === userId.toString();
};

const findAuthorizedGroup = async (groupId, userId, { populate = true } = {}) => {
  if (!isValidObjectId(groupId)) {
    throw new AppError('Invalid group ID.', 400);
  }

  const baseQuery = Group.findById(groupId);
  const group = populate ? await populateGroup(baseQuery) : await baseQuery;

  if (!group) {
    throw new AppError('Group not found.', 404);
  }

  if (!hasMember(group, userId)) {
    throw new AppError('You do not have permission to access this group.', 403);
  }

  return group;
};

export const createGroup = async (req, res) => {
  const { isValid, errors, sanitized } = validateCreateGroupInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const created = await Group.create({
    name: sanitized.name,
    description: sanitized.description,
    illustration: sanitized.illustration,
    color: sanitized.color,
    createdBy: req.userId,
    members: [req.userId],
  });

  const group = await populateGroup(Group.findById(created._id));

  return sendResponse(res, 201, {
    success: true,
    message: 'Group created successfully.',
    data: {
      group: group.toSafeObject(),
    },
  });
};

export const getGroups = async (req, res) => {
  const groups = await populateGroup(
    Group.find({ members: req.userId }).sort({ updatedAt: -1 })
  );

  return sendResponse(res, 200, {
    success: true,
    message: 'Groups fetched successfully.',
    data: {
      groups: groups.map((group) => group.toSafeObject()),
    },
  });
};

export const getGroupById = async (req, res) => {
  const group = await findAuthorizedGroup(req.params.id, req.userId);

  return sendResponse(res, 200, {
    success: true,
    message: 'Group fetched successfully.',
    data: {
      group: group.toSafeObject(),
    },
  });
};

export const updateGroup = async (req, res) => {
  const group = await findAuthorizedGroup(req.params.id, req.userId, { populate: false });

  if (!isOwner(group, req.userId)) {
    throw new AppError('Only the group creator can edit this group.', 403);
  }

  const { isValid, errors, sanitized } = validateUpdateGroupInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  Object.assign(group, sanitized);
  await group.save();

  const updated = await populateGroup(Group.findById(group._id));

  return sendResponse(res, 200, {
    success: true,
    message: 'Group updated successfully.',
    data: {
      group: updated.toSafeObject(),
    },
  });
};

export const deleteGroup = async (req, res) => {
  const group = await findAuthorizedGroup(req.params.id, req.userId, { populate: false });

  if (!isOwner(group, req.userId)) {
    throw new AppError('Only the group creator can delete this group.', 403);
  }

  await runWithOptionalTransaction(async (session) => {
    const opts = session ? { session } : {};
    await Expense.deleteMany({ groupId: group._id }, opts);
    await Settlement.deleteMany({ groupId: group._id }, opts);
    await Group.deleteOne({ _id: group._id }, opts);
  });

  return sendResponse(res, 200, {
    success: true,
    message: 'Group deleted successfully.',
    data: null,
  });
};

export const addMember = async (req, res) => {
  const group = await findAuthorizedGroup(req.params.id, req.userId, { populate: false });

  const { isValid, errors, sanitized } = validateAddMemberInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const userToAdd = await User.findOne({ email: sanitized.email });
  if (!userToAdd) {
    throw new AppError('No registered Splitly user found with that email address.', 404);
  }

  if (hasMember(group, userToAdd._id)) {
    throw new AppError('This user is already a member of the group.', 409);
  }

  group.members.push(userToAdd._id);
  await group.save();

  const updated = await populateGroup(Group.findById(group._id));

  return sendResponse(res, 200, {
    success: true,
    message: `${userToAdd.name} added to the group.`,
    data: {
      group: updated.toSafeObject(),
    },
  });
};

export const removeMember = async (req, res) => {
  const { id: groupId, userId: targetUserId } = req.params;

  if (!isValidObjectId(targetUserId)) {
    throw new AppError('Invalid member user ID.', 400);
  }

  const group = await findAuthorizedGroup(groupId, req.userId, { populate: false });

  const callerIsOwner = isOwner(group, req.userId);
  const callerIsLeaving = req.userId === targetUserId;

  if (!callerIsOwner && !callerIsLeaving) {
    throw new AppError('Only the group creator can remove other members.', 403);
  }

  if (isOwner(group, targetUserId)) {
    throw new AppError(
      'The group creator cannot be removed from the group. Delete the group instead.',
      400
    );
  }

  if (!hasMember(group, targetUserId)) {
    throw new AppError('User is not a member of this group.', 404);
  }

  // Prevent removing a member who still has an unsettled balance in this group
  const [groupExpenses, groupSettlements] = await Promise.all([
    Expense.find({ groupId: group._id }).lean(),
    Settlement.find({ groupId: group._id }).lean(),
  ]);
  const balances = calculateGroupBalances({
    members: group.members,
    expenses: groupExpenses,
    settlements: groupSettlements,
  });
  const targetBalance = balances.find((b) => b.userId === targetUserId)?.netBalance || 0;
  if (targetBalance !== 0) {
    const rupees = (Math.abs(targetBalance) / 100).toFixed(2);
    const direction = targetBalance < 0 ? `owes ₹${rupees}` : `is owed ₹${rupees}`;
    throw new AppError(
      `Cannot remove this member while they have an unsettled balance (${direction}). Settle up first.`,
      409
    );
  }

  group.members = group.members.filter((memberId) => memberId.toString() !== targetUserId);
  await group.save();

  const updated = await populateGroup(Group.findById(group._id));

  return sendResponse(res, 200, {
    success: true,
    message: callerIsLeaving ? 'You left the group.' : 'Member removed from the group.',
    data: {
      group: updated.toSafeObject(),
    },
  });
};
