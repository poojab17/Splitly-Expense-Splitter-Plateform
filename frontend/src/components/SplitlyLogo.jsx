import { Link } from 'react-router-dom';

function SplitlyLogo({ size = 'hero', asLink = false }) {
  const className = `splitly-logo splitly-logo--${size}`;

  const content = (
    <>
      <span>splitly</span>
      <span className="splitly-logo__dot" aria-hidden="true" />
    </>
  );

  if (asLink) {
    return (
      <Link to="/" className={className} aria-label="Splitly home">
        {content}
      </Link>
    );
  }

  return (
    <div className={className} aria-label="Splitly">
      {content}
    </div>
  );
}

export default SplitlyLogo;
