import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import SplitlyLogo from '../components/SplitlyLogo.jsx';
import BlobCharacters from '../components/BlobCharacters.jsx';

function AuthLayout({
  children,
  visualHeadline = 'Good friends. Clear expenses.',
  visualSubtitle = 'Keep trips, dinners, and shared bills light and friendly.',
  bubbleText = 'Split it~',
  backTo = '/',
  backLabel = 'Back to welcome',
}) {
  return (
    <main className="form-layout">
      <div className="form-shell">
        <aside className="form-visual" aria-label="Splitly visual introduction">
          <div>
            <div className="form-visual__top">
              <SplitlyLogo size="compact" asLink />
            </div>
            <div className="form-visual__copy">
              <h2 className="form-visual__headline">{visualHeadline}</h2>
              <p className="form-visual__sub">{visualSubtitle}</p>
            </div>
          </div>

          <div className="form-visual__art">
            <BlobCharacters bubbleText={bubbleText} compact />
          </div>
        </aside>

        <section className="form-panel">
          <div className="form-panel__inner">
            <Link to={backTo} className="back-link">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>{backLabel}</span>
            </Link>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

export default AuthLayout;
