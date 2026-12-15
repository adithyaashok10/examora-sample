import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { SkipLink } from '../components/SkipLink';
import { MathRenderer } from '../components/MathRenderer';

describe('Examora Accessibility Core Components', () => {
  it('renders Skip to main content link with proper anchor target and accessible label', () => {
    render(<SkipLink />);
    const link = screen.getByRole('link', { name: /skip to main content/i });
    expect(link).toBeDefined();
    expect(link.getAttribute('href')).toBe('#main-content');
  });

  it('renders MathRenderer with role="math" and descriptive screen-reader speech label', () => {
    render(
      <MathRenderer
        latex="O(n \log n)"
        speechText="Big-O of n log n"
      />
    );
    const mathElement = screen.getByRole('math');
    expect(mathElement).toBeDefined();
    expect(mathElement.getAttribute('aria-label')).toBe('Big-O of n log n');
  });

  it('translates complex LaTeX expressions to natural spoken phonetic English', async () => {
    const { latexToAccessibleSpeech } = await import('../components/MathRenderer');
    expect(latexToAccessibleSpeech('\\frac{a}{b}')).toBe('fraction a over b');
    expect(latexToAccessibleSpeech('\\sqrt{x}')).toBe('square root of x');
    expect(latexToAccessibleSpeech('T(n) = 2T\\left(\\frac{n}{2}\\right) + O(n)')).toBe('T(n) = 2T(fraction n over 2) + Big O of n');
  });
});
