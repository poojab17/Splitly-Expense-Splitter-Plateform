import DashboardLayout from '../layouts/DashboardLayout.jsx';
import EmptyState from '../components/dashboard/EmptyState.jsx';

function AnalyticsPage() {
  return (
    <DashboardLayout>
      <header className="dash-page-header">
        <h1 className="dash-page-header__title">Analytics</h1>
        <p className="dash-page-header__sub">
          Friendly spending breakdowns and group trends once you have shared expenses.
        </p>
      </header>

      <section className="dash-panel">
        <EmptyState
          blob="pink"
          title="Nothing to chart yet"
          description="Visual spending insights will appear here once expenses are tracked."
        />
      </section>
    </DashboardLayout>
  );
}

export default AnalyticsPage;
