import React from 'react';

export const SkipLink: React.FC = () => {
  const handleSkipToMain = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const mainEl = document.getElementById('main-content');
    if (mainEl) {
      e.preventDefault();
      mainEl.focus();
      if (typeof mainEl.scrollIntoView === 'function') {
        mainEl.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    }
  };

  return (
    <a
      href="#main-content"
      onClick={handleSkipToMain}
      className="skip-link focus:ring-4 focus:ring-indigo-500 focus:outline-none"
    >
      Skip to main content (Press Enter)
    </a>
  );
};
