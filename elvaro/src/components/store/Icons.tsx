type P = { className?: string; filled?: boolean };
const S = ({ children, className = "size-[18px]", filled }: P & { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
);
export const Search = (p: P) => <S {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></S>;
export const User = (p: P) => <S {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.500-6 8-6s7 2 8 6" /></S>;
export const Bag = (p: P) => <S {...p}><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></S>;
export const Heart = (p: P) => <S {...p}><path d="M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.400 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10Z" /></S>;
export const Eye = (p: P) => <S {...p}><path d="M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.500" /></S>;
export const Plus = (p: P) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const Arrow = (p: P) => <S {...p}><path d="M4 12h15M13 6l6 6-6 6" /></S>;
export const Back = (p: P) => <S {...p}><path d="M20 12H5M11 6l-6 6 6 6" /></S>;
export const Close = (p: P) => <S {...p}><path d="M6 6l12 12M18 6 6 18" /></S>;
export const Menu = (p: P) => <S {...p}><path d="M4 7h16M4 12h16M4 17h16" /></S>;
export const Pause = (p: P) => <S {...p}><path d="M9 6v12M15 6v12" /></S>;
export const Play = (p: P) => <S {...p}><path d="M8 5l11 7-11 7Z" /></S>;
export const Scale = (p: P) => <S {...p}><path d="M12 4v16M7 20h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0L5 7Zm14 0-3 6a3 3 0 0 0 6 0l-3-6Z" /></S>;
export const Check = (p: P) => <S {...p}><path d="m5 12 5 5 9-10" /></S>;
export const Filter = (p: P) => <S {...p}><path d="M4 6h16M7 12h10M10 18h4" /></S>;
