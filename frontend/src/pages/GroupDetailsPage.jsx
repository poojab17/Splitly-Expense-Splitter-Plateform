import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Crown,
  LogOut,
  Mail,
  Pencil,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import Button from '../components/Button.jsx';
import FormInput from '../components/FormInput.jsx';
import FormAlert from '../components/FormAlert.jsx';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import LoadingSkeleton from '../components/dashboard/LoadingSkeleton.jsx';
import MiniBlob from '../components/dashboard/MiniBlob.jsx';
import CreateGroupModal from '../components/groups/CreateGroupModal.jsx';
import AddExpenseModal from '../components/expenses/AddExpenseModal.jsx';
import ExpenseCard from '../components/expenses/ExpenseCard.jsx';
import GroupBalancesPanel from '../components/expenses/GroupBalancesPanel.jsx';
import { useAuth } from '../hooks/useAuth.js';
import {
  addGroupMember,
  deleteGroup,
  fetchGroupById,
  removeGroupMember,
  updateGroup,
} from '../services/groupService.js';
import {
  createExpense,
  deleteExpense,
  fetchExpensesByGroup,
  updateExpense,
} from '../services/expenseService.js';
import {
  fetchGroupBalances,
  recordSettlement,
} from '../services/settlementService.js';
import { formatDate, formatPaise, getInitials } from '../utils/formatters.js';
import { validateEmail } from '../utils/validators.js';

function GroupDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [group, setGroup] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [memberEmail, setMemberEmail] = useState('');
  const [memberError, setMemberError] = useState('');
  const [memberStatus, setMemberStatus] = useState({ type: '', message: '' });
  const [isAddingMember, setIsAddingMember] = useState(false);

  const [removingUserId, setRemovingUserId] = useState(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState('');

  const [expenses, setExpenses] = useState([]);
  const [isLoadingExpenses, setIsLoadingExpenses] = useState(true);
  const [balanceData, setBalanceData] = useState(null);
  const [isLoadingBalances, setIsLoadingBalances] = useState(true);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [deletingExpenseId, setDeletingExpenseId] = useState(null);

  const loadGroupBalances = useCallback(async () => {
    setIsLoadingBalances(true);
    try {
      const response = await fetchGroupBalances(id);
      setBalanceData(response?.data || null);
    } catch {
      setBalanceData(null);
    } finally {
      setIsLoadingBalances(false);
    }
  }, [id]);

  const loadGroupExpenses = useCallback(async () => {
    setIsLoadingExpenses(true);
    try {
      const response = await fetchExpensesByGroup(id);
      setExpenses(response?.data?.expenses || []);
    } catch {
      setExpenses([]);
    } finally {
      setIsLoadingExpenses(false);
    }
  }, [id]);

  const loadGroup = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const response = await fetchGroupById(id);
      setGroup(response?.data?.group || null);
      await Promise.all([loadGroupExpenses(), loadGroupBalances()]);
    } catch (err) {
      setLoadError(err.message || 'Could not load this group.');
      setGroup(null);
    } finally {
      setIsLoading(false);
    }
  }, [id, loadGroupExpenses, loadGroupBalances]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  const ownerId =
    typeof group?.createdBy === 'object' ? group?.createdBy?.id : group?.createdBy;
  const isOwner = Boolean(group && user?.id && ownerId === user.id);

  const handleAddMember = async (event) => {
    event.preventDefault();
    const validationError = validateEmail(memberEmail);
    setMemberError(validationError);
    setMemberStatus({ type: '', message: '' });
    if (validationError) return;

    setIsAddingMember(true);
    try {
      const response = await addGroupMember(id, memberEmail);
      if (response?.data?.group) {
        setGroup(response.data.group);
      }
      setMemberEmail('');
      setMemberStatus({
        type: 'success',
        message: response?.message || 'Member added successfully.',
      });
    } catch (err) {
      setMemberStatus({
        type: 'error',
        message: err.message || 'Could not add member.',
      });
    } finally {
      setIsAddingMember(false);
    }
  };

  const handleRemoveMember = async (member) => {
    const isLeavingSelf = member.id === user?.id;
    const confirmed = window.confirm(
      isLeavingSelf
        ? `Are you sure you want to leave "${group.name}"?`
        : `Remove ${member.name} from "${group.name}"?`
    );
    if (!confirmed) return;

    setRemovingUserId(member.id);
    setActionError('');
    setMemberStatus({ type: '', message: '' });

    try {
      const response = await removeGroupMember(id, member.id);
      if (isLeavingSelf) {
        navigate('/groups', { replace: true });
        return;
      }
      if (response?.data?.group) {
        setGroup(response.data.group);
      }
      setMemberStatus({
        type: 'success',
        message: response?.message || 'Member removed.',
      });
    } catch (err) {
      setActionError(err.message || 'Could not remove member.');
    } finally {
      setRemovingUserId(null);
    }
  };

  const handleUpdateGroup = async (payload) => {
    const response = await updateGroup(id, payload);
    if (response?.data?.group) {
      setGroup(response.data.group);
    }
  };

  const handleDeleteGroup = async () => {
    const confirmed = window.confirm(
      `Delete "${group.name}"? This cannot be undone.`
    );
    if (!confirmed) return;

    setIsDeleting(true);
    setActionError('');
    try {
      await deleteGroup(id);
      navigate('/groups', { replace: true });
    } catch (err) {
      setActionError(err.message || 'Could not delete this group.');
      setIsDeleting(false);
    }
  };

  const handleSaveExpense = async (payload) => {
    if (editingExpense) {
      await updateExpense(editingExpense.id, payload);
    } else {
      await createExpense({ ...payload, groupId: id });
    }
    await Promise.all([loadGroupExpenses(), loadGroupBalances()]);
  };

  const handleDeleteExpense = async (expense) => {
    const confirmed = window.confirm(
      `Delete "${expense.description}" (${formatPaise(expense.amount)})?`
    );
    if (!confirmed) return;

    setDeletingExpenseId(expense.id);
    setActionError('');
    try {
      await deleteExpense(expense.id);
      setExpenses((prev) => prev.filter((item) => item.id !== expense.id));
      await loadGroupBalances();
    } catch (err) {
      setActionError(err.message || 'Could not delete expense.');
    } finally {
      setDeletingExpenseId(null);
    }
  };

  const handleRecordSettlement = async (payload) => {
    const response = await recordSettlement({ ...payload, groupId: id });
    if (response?.data?.summary) {
      setBalanceData({
        groupId: id,
        ...response.data.summary,
        settlementHistory: response.data.settlementHistory || [],
      });
    } else {
      await loadGroupBalances();
    }
  };

  return (
    <DashboardLayout>
      <div>
        <Link to="/groups" className="back-link" style={{ marginLeft: 0 }}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to groups</span>
        </Link>
      </div>

      {isLoading ? (
        <section className="dash-panel">
          <LoadingSkeleton rows={3} />
        </section>
      ) : loadError ? (
        <section className="dash-panel">
          <EmptyState
            blob="pink"
            title="Can't open this group"
            description={loadError}
            action={
              <Link to="/groups" className="btn btn--primary">
                Back to your groups
              </Link>
            }
          />
        </section>
      ) : group ? (
        <>
          {/* Group Hero */}
          <section
            className="group-hero"
            style={{ backgroundColor: group.color || '#e3f0ff' }}
          >
            <div className="group-hero__left">
              <div className="group-hero__mascot" aria-hidden="true">
                <MiniBlob variant={group.illustration || 'blue'} size={54} />
              </div>
              <div style={{ minWidth: 0 }}>
                <h1 className="group-hero__title">{group.name}</h1>
                {group.description && (
                  <p className="group-hero__desc">{group.description}</p>
                )}
                <p className="group-hero__meta">
                  {group.memberCount} {group.memberCount === 1 ? 'member' : 'members'} · Created{' '}
                  {formatDate(group.createdAt)}
                </p>
              </div>
            </div>

            <div className="group-hero__actions">
              {isOwner ? (
                <>
                  <Button
                    variant="outline"
                    leftIcon={<Pencil size={16} aria-hidden="true" />}
                    onClick={() => setIsEditOpen(true)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    className="danger-btn"
                    leftIcon={<Trash2 size={16} aria-hidden="true" />}
                    loading={isDeleting}
                    onClick={handleDeleteGroup}
                  >
                    Delete
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  className="danger-btn"
                  leftIcon={<LogOut size={16} aria-hidden="true" />}
                  loading={removingUserId === user?.id}
                  onClick={() => handleRemoveMember({ id: user.id, name: user.name })}
                >
                  Leave group
                </Button>
              )}
            </div>
          </section>

          {actionError && <FormAlert type="error" message={actionError} />}

          <GroupBalancesPanel
            balanceData={balanceData}
            isLoading={isLoadingBalances}
            currentUserId={user?.id}
            isGroupOwner={isOwner}
            groupId={id}
            onSettle={handleRecordSettlement}
            onBalancesUpdate={(next) => setBalanceData(next)}
          />

          <div className="dash-split">
            {/* Members Panel */}
            <section className="dash-panel" aria-labelledby="members-heading">
              <div className="dash-section__head">
                <h2 id="members-heading" className="dash-section__title">
                  Members ({group.memberCount})
                </h2>
              </div>

              <form className="add-member-form" onSubmit={handleAddMember} noValidate>
                <FormInput
                  id="add-member-email"
                  name="memberEmail"
                  label="Add member by email"
                  type="email"
                  placeholder="friend@example.com"
                  leftIcon={<Mail size={17} />}
                  value={memberEmail}
                  onChange={(event) => {
                    setMemberEmail(event.target.value);
                    if (memberError) setMemberError('');
                    if (memberStatus.message) setMemberStatus({ type: '', message: '' });
                  }}
                  error={memberError}
                  disabled={isAddingMember}
                />
                <Button
                  type="submit"
                  variant="primary"
                  leftIcon={<UserPlus size={17} aria-hidden="true" />}
                  loading={isAddingMember}
                >
                  Add
                </Button>
              </form>

              {memberStatus.message && (
                <FormAlert type={memberStatus.type || 'info'} message={memberStatus.message} />
              )}

              <div className="member-list">
                {(group.members || []).map((member) => {
                  const memberIsOwner = member.id === ownerId;
                  const memberIsSelf = member.id === user?.id;
                  const canRemove = !memberIsOwner && (isOwner || memberIsSelf);

                  return (
                    <article key={member.id} className="member-row">
                      <div className="member-row__left">
                        <span className="dash-avatar" aria-hidden="true">
                          {member.avatar ? (
                            <img src={member.avatar} alt="" />
                          ) : (
                            getInitials(member.name)
                          )}
                        </span>
                        <div className="member-row__info">
                          <p className="member-row__name">
                            <span>
                              {member.name}
                              {memberIsSelf ? ' (You)' : ''}
                            </span>
                            {memberIsOwner && (
                              <span className="owner-badge">
                                <Crown size={11} aria-hidden="true" />
                                Owner
                              </span>
                            )}
                          </p>
                          <p className="member-row__email">{member.email}</p>
                        </div>
                      </div>

                      {canRemove && (
                        <button
                          type="button"
                          className="member-remove-btn"
                          disabled={removingUserId === member.id}
                          onClick={() => handleRemoveMember(member)}
                        >
                          {memberIsSelf ? (
                            <LogOut size={14} aria-hidden="true" />
                          ) : (
                            <UserMinus size={14} aria-hidden="true" />
                          )}
                          <span>{memberIsSelf ? 'Leave' : 'Remove'}</span>
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Group Expenses */}
            <section className="dash-panel" aria-labelledby="group-expenses-heading">
              <div className="dash-section__head">
                <h2 id="group-expenses-heading" className="dash-section__title">
                  Group expenses ({expenses.length})
                </h2>
                <Button
                  variant="primary"
                  leftIcon={<Plus size={16} aria-hidden="true" />}
                  onClick={() => {
                    setEditingExpense(null);
                    setIsExpenseModalOpen(true);
                  }}
                >
                  Add expense
                </Button>
              </div>

              {isLoadingExpenses ? (
                <LoadingSkeleton rows={2} />
              ) : expenses.length === 0 ? (
                <EmptyState
                  blob={group.illustration || 'yellow'}
                  title={`No expenses in ${group.name} yet`}
                  description="Add the first shared bill for this group and split it equally."
                />
              ) : (
                <div className="expense-list">
                  {expenses.map((expense) => (
                    <ExpenseCard
                      key={expense.id}
                      expense={expense}
                      currentUserId={user?.id}
                      showGroupBadge={false}
                      onEdit={(item) => {
                        setEditingExpense(item);
                        setIsExpenseModalOpen(true);
                      }}
                      onDelete={handleDeleteExpense}
                      isDeleting={deletingExpenseId === expense.id}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          <CreateGroupModal
            isOpen={isEditOpen}
            onClose={() => setIsEditOpen(false)}
            onSubmit={handleUpdateGroup}
            initialGroup={group}
          />

          <AddExpenseModal
            isOpen={isExpenseModalOpen}
            onClose={() => {
              setIsExpenseModalOpen(false);
              setEditingExpense(null);
            }}
            onSubmit={handleSaveExpense}
            lockedGroup={group}
            initialExpense={editingExpense}
          />
        </>
      ) : null}
    </DashboardLayout>
  );
}

export default GroupDetailsPage;
