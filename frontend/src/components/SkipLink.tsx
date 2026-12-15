import React from 'react';

export const SkipLink: React.FC = () => {
  return (
    <a
      href="#main-content"
      className="skip-link focus:ring-4 focus:ring-teal-400 focus:outline-none"
    >
      Skip to main content (Press Enter)
    </a>
  );
};
