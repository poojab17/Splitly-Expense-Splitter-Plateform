import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import ActivityItem from './ActivityItem.jsx';
import EmptyState from './EmptyState.jsx';
import LoadingSkeleton from './LoadingSkeleton.jsx';
import FormAlert from '../FormAlert.jsx';

function RecentActivitySection({ activities = [], isLoading = false, error = '' }) {
  return (
    <section className="dash-panel" aria-labelledby="activity-heading">
      <div className="dash-section__head">
        <h2 id="activity-heading" className="dash-section__title">
          Recent activity
        </h2>
        <Link to="/expenses" className="dash-section__link">
          <span>Expenses</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <FormAlert type="error" message={error} />
      ) : activities.length === 0 ? (
        <EmptyState
          blob="peach"
          title="No recent activity"
          description="Shared expenses and settlements will show up here as soon as you add them."
        />
      ) : (
        <div className="activity-list">
          {activities.map((activity) => (
            <ActivityItem key={activity.id || activity._id} activity={activity} />
          ))}
        </div>
      )}
    </section>
  );
}

export default RecentActivitySection;
