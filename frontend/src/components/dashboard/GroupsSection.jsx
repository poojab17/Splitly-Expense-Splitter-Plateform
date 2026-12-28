import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import GroupCard from './GroupCard.jsx';
import EmptyState from './EmptyState.jsx';
import LoadingSkeleton from './LoadingSkeleton.jsx';
import FormAlert from '../FormAlert.jsx';
import Button from '../Button.jsx';

function GroupsSection({ groups = [], isLoading = false, error = '', onCreateGroup }) {
  return (
    <section className="dash-panel" aria-labelledby="groups-heading">
      <div className="dash-section__head">
        <h2 id="groups-heading" className="dash-section__title">
          Your groups
        </h2>
        <Link to="/groups" className="dash-section__link">
          <span>View all</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : error ? (
        <FormAlert type="error" message={error} />
      ) : groups.length === 0 ? (
        <EmptyState
          blob="blue"
          title="No groups yet"
          description="Create your first group to start splitting trips, dinners, or rent with friends."
          action={
            onCreateGroup && (
              <Button variant="primary" onClick={onCreateGroup}>
                Create group
              </Button>
            )
          }
        />
      ) : (
        <div className="groups-grid">
          {groups.map((group) => (
            <GroupCard key={group.id || group._id} group={group} />
          ))}
        </div>
      )}
    </section>
  );
}

export default GroupsSection;
