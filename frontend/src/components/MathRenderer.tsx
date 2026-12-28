import React, { useMemo } from 'react';
import katex from 'katex';

export function latexToAccessibleSpeech(latex: string): string {
  if (!latex) return '';
  let s = latex.trim();
  s = s.replace(/^\$+|\$+$/g, '').replace(/^\\\[|\\\]$/g, '');

  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, 'fraction $1 over $2');
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, 'square root of $1');
  s = s.replace(/\\sqrt\s*(\w+)/g, 'square root of $1');
  s = s.replace(/\\sum_\{([^{}]+)\}\^\{([^{}]+)\}/g, 'sum from $1 to $2');
  s = s.replace(/\\sum/g, 'summation');
  s = s.replace(/\\int_\{([^{}]+)\}\^\{([^{}]+)\}/g, 'integral from $1 to $2');
  s = s.replace(/\\left\s*\(/g, '(');
  s = s.replace(/\\right\s*\)/g, ')');
  s = s.replace(/\\left\s*\[/g, '[');
  s = s.replace(/\\right\s*\]/g, ']');
  s = s.replace(/\\left\s*\\\{/g, '{');
  s = s.replace(/\\right\s*\\\}/g, '}');
  s = s.replace(/\\left|\\right/g, '');

  s = s.replace(/\\int/g, 'integral');
  s = s.replace(/\\lim_\{([^{}]+)\s*(?:\\to|->)\s*([^{}]+)\}/g, 'limit as $1 approaches $2');
  s = s.replace(/(\w+)\^2\b/g, '$1 squared');
  s = s.replace(/(\w+)\^3\b/g, '$1 cubed');
  s = s.replace(/(\w+)\^\{([^{}]+)\}/g, '$1 to the power of $2');
  s = s.replace(/(\w+)\^(\w+)/g, '$1 to the power of $2');
  s = s.replace(/(\w+)_\{([^{}]+)\}/g, '$1 sub $2');
  s = s.replace(/(\w+)_(\w+)/g, '$1 sub $2');
  s = s.replace(/\\Theta/g, 'Theta');
  s = s.replace(/\\Omega/g, 'Omega');
  s = s.replace(/O\((.*?)\)/g, 'Big O of $1');
  s = s.replace(/\\le\b|\\leq\b/g, 'less than or equal to');
  s = s.replace(/\\ge\b|\\geq\b/g, 'greater than or equal to');
  s = s.replace(/\\ne\b|\\neq\b/g, 'not equal to');
  s = s.replace(/\\approx\b/g, 'approximately equal to');
  s = s.replace(/\\times\b/g, 'times');
  s = s.replace(/\\cdot\b/g, 'dot');
  s = s.replace(/\\pm\b/g, 'plus or minus');
  s = s.replace(/\\alpha\b/g, 'alpha');
  s = s.replace(/\\beta\b/g, 'beta');
  s = s.replace(/\\theta\b/g, 'theta');
  s = s.replace(/\\pi\b/g, 'pi');
  s = s.replace(/\\infty\b/g, 'infinity');
  s = s.replace(/\\forall\b/g, 'for all');
  s = s.replace(/\\exists\b/g, 'there exists');
  s = s.replace(/\\land\b/g, 'and');
  s = s.replace(/\\lor\b/g, 'or');
  s = s.replace(/\\neg\b/g, 'not');
  s = s.replace(/\\Rightarrow\b/g, 'implies');
  s = s.replace(/\\Leftrightarrow\b/g, 'if and only if');
  s = s.replace(/\\log\b/g, 'log');
  s = s.replace(/\\ln\b/g, 'natural log');
  s = s.replace(/\\/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

interface MathRendererProps {
  latex: string;
  displayMode?: boolean;
  speechText?: string;
  mathmlContent?: string;
}

export const MathRenderer: React.FC<MathRendererProps> = ({
  latex,
  displayMode = false,
  speechText,
  mathmlContent,
}) => {
  const { visualHtml, accessibleMathml } = useMemo(() => {
    try {
      const htmlOut = katex.renderToString(latex, {
        displayMode,
        throwOnError: false,
        output: 'html',
      });
      let mlOut = mathmlContent || '';
      if (!mlOut) {
        const mlRaw = katex.renderToString(latex, {
          displayMode,
          throwOnError: false,
          output: 'mathml',
        });
        const match = mlRaw.match(/<math[\s\S]*<\/math>/i);
        mlOut = match ? match[0] : '';
      }
      return { visualHtml: htmlOut, accessibleMathml: mlOut };
    } catch {
      return { visualHtml: latex, accessibleMathml: mathmlContent || '' };
    }
  }, [latex, displayMode, mathmlContent]);

  // Generate natural phonetic speech description for screen readers and TTS
  const accessibleSpeech = speechText || `Mathematical equation: ${latexToAccessibleSpeech(latex)}`;

  return (
    <span
      className="inline-block my-1"
      role="math"
      aria-label={accessibleSpeech}
      data-mathml={accessibleMathml || undefined}
    >
      <span
        dangerouslySetInnerHTML={{ __html: visualHtml }}
        aria-hidden="true"
      />
      <span className="sr-only">{accessibleSpeech}</span>
    </span>
  );
};
