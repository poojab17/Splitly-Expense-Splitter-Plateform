import CornerBlobs from '../components/CornerBlobs.jsx';
import SplitlyLogo from '../components/SplitlyLogo.jsx';

function FramedAuthLayout({
  children,
  logoSize = 'framed',
  logoAsLink = false,
  bubbleText = 'Split it~',
  className = '',
}) {
  return (
    <main className={`framed-page ${className}`.trim()}>
      <CornerBlobs bubbleText={bubbleText} />

      <div className="framed-center">
        <div className="framed-logo">
          <SplitlyLogo size={logoSize} asLink={logoAsLink} />
        </div>
        {children}
      </div>
    </main>
  );
}

export default FramedAuthLayout;
