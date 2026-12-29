import React from 'react';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  showText?: boolean;
  textClassName?: string;
}

export const Logo: React.FC<LogoProps> = ({
  className = '',
  size = 'md',
  showText = false,
  textClassName = '',
}) => {
  const sizeMap = {
    sm: 'w-7 h-7',
    md: 'w-10 h-10',
    lg: 'w-14 h-14',
    xl: 'w-20 h-20',
    '2xl': 'w-28 h-28',
  };

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <img
        src="/logo.png"
        alt="Examora Logo"
        className={`${sizeMap[size]} object-contain shrink-0 drop-shadow-sm select-none transition-transform`}
        loading="eager"
      />
      {showText && (
        <div className={`flex flex-col ${textClassName}`}>
          <span className="leading-none text-xl font-black text-slate-900 dark:text-white tracking-tight">
            EXAMORA
          </span>
          <span className="text-[10px] text-indigo-700 dark:text-indigo-400 font-bold tracking-wider">
            ACCESSIBLE ASSESSMENTS
          </span>
        </div>
      )}
    </div>
  );
};

export default Logo;
