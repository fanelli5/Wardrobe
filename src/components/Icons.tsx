type P = { size?: number };
const S = ({ size = 28, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const TodayIcon = () => <S><path d="M8.5 3.5 4 5.5 2.5 10l3 1.2V20.5h13V11.2l3-1.2L20 5.5l-4.5-2c-.6 1.6-1.9 2.5-3.5 2.5s-2.9-.9-3.5-2.5z" /></S>;
export const ClosetIcon = () => <S><path d="M12 6a2 2 0 1 1 2 2c-1 0-2 .6-2 1.6V11l8.4 5.1A1.5 1.5 0 0 1 19.6 19H4.4a1.5 1.5 0 0 1-.8-2.9L12 11" /></S>;
export const HistoryIcon = () => <S><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></S>;
export const SettingsIcon = () => <S><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2.2" /><circle cx="10" cy="17" r="2.2" /></S>;
