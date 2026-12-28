import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import Button from '../components/Button.jsx';
import FormAlert from '../components/FormAlert.jsx';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import LoadingSkeleton from '../components/dashboard/LoadingSkeleton.jsx';
import MiniBlob from '../components/dashboard/MiniBlob.jsx';
import CreateGroupModal from '../components/groups/CreateGroupModal.jsx';
import { createGroup, fetchGroups } from '../services/groupService.js';

function GroupsPage() {
  const [groups, setGroups] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const loadGroups = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await fetchGroups();
      setGroups(response?.data?.groups || []);
    } catch (err) {
      setError(err.message || 'Unable to load your groups right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const handleCreateGroup = async (payload) => {
    const response = await createGroup(payload);
    const createdGroup = response?.data?.group;
    if (createdGroup) {
      setGroups((prev) => [createdGroup, ...prev]);
    } else {
      await loadGroups();
    }
  };

  return (
    <DashboardLayout>
      <header className="groups-header">
        <div className="dash-page-header">
          <h1 className="dash-page-header__title">Groups</h1>
          <p className="dash-page-header__sub">
            Organize trips, roommates, dinners, and shared bills with your friends.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus size={18} aria-hidden="true" />}
          onClick={() => setIsModalOpen(true)}
        >
          Create group
        </Button>
      </header>

      {isLoading ? (
        <section className="dash-panel">
          <LoadingSkeleton rows={3} />
        </section>
      ) : error ? (
        <section className="dash-panel">
          <FormAlert type="error" message={error} />
          <div>
            <Button variant="outline" onClick={loadGroups}>
              Try again
            </Button>
          </div>
        </section>
      ) : groups.length === 0 ? (
        <section className="dash-panel">
          <EmptyState
            blob="blue"
            title="No groups yet"
            description="Create your first group to start splitting trips, dinners, or rent with friends."
            action={
              <Button
                variant="primary"
                leftIcon={<Plus size={18} aria-hidden="true" />}
                onClick={() => setIsModalOpen(true)}
              >
                Create your first group
              </Button>
            }
          />
        </section>
      ) : (
        <section className="groups-overview-grid" aria-label="Your groups">
          {groups.map((group) => {
            const count = Number(group.memberCount ?? group.members?.length ?? 0);
            return (
              <Link
                key={group.id}
                to={`/groups/${group.id}`}
                className="group-tile"
                style={{ backgroundColor: group.color || '#e3f0ff' }}
              >
                <div>
                  <div className="group-tile__top">
                    <div className="group-tile__mascot" aria-hidden="true">
                      <MiniBlob variant={group.illustration || 'blue'} size={42} />
                    </div>
                    <span className="group-tile__pill">
                      {count} {count === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                  <h2 className="group-tile__name" style={{ marginTop: '0.85rem' }}>
                    {group.name}
                  </h2>
                  <p className="group-tile__desc">
                    {group.description || 'Open group to manage members and view upcoming expenses.'}
                  </p>
                </div>

                <div className="group-tile__footer">
                  <span>View details</span>
                  <ChevronRight size={17} aria-hidden="true" />
                </div>
              </Link>
            );
          })}
        </section>
      )}

      <CreateGroupModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateGroup}
      />
    </DashboardLayout>
  );
}

export default GroupsPage;
