import { ArrowLeftRight, PlusCircle, Users } from 'lucide-react';

const ACTIONS = [
  { id: 'create-group', label: 'Create group', icon: Users, tone: 'pink' },
  { id: 'add-expense', label: 'Add expense', icon: PlusCircle, tone: 'yellow' },
  { id: 'settle-up', label: 'Settle up', icon: ArrowLeftRight, tone: 'mint' },
];

function QuickActions({ onAction }) {
  return (
    <div className="quick-actions" role="group" aria-label="Quick actions">
      {ACTIONS.map(({ id, label, icon: Icon, tone }) => (
        <button
          key={id}
          type="button"
          className="quick-action-btn"
          onClick={() => onAction(id, label)}
        >
          <span className={`quick-action-btn__icon quick-action-btn__icon--${tone}`} aria-hidden="true">
            <Icon size={20} />
          </span>
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

export default QuickActions;
