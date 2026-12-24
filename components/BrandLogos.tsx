import Image from "next/image";

type LogoProps = {
  // Empty when nearby text already names it.
  alt?: string;
  className?: string;
  priority?: boolean;
};

// Both logos are sized by their lettering (--logo-h in globals.css), so the same
// height always looks the same size. The FMC star hangs outside its box and
// never pushes the alignment.
export function FmcLogo({ alt = "FIRST Media Community", className = "", priority }: LogoProps) {
  return (
    <span className={`brand-logo brand-logo--fmc ${className}`}>
      <Image alt={alt} height={94} priority={priority} src="/fmc-logo.svg" width={294} />
    </span>
  );
}

export function FrcteesLogo({ alt = "FRCtees", className = "", priority }: LogoProps) {
  return (
    <span className={`brand-logo brand-logo--frctees ${className}`}>
      <Image alt={alt} height={85} priority={priority} src="/frctees-logo.svg" width={477} />
    </span>
  );
}

export function FmcFrcteesLockup() {
  return (
    <div className="brand-lockup">
      <FmcLogo priority />
      {/* Drawn, not typed: a text "×" never sits exactly in the middle. */}
      <svg aria-hidden="true" className="brand-lockup-x" viewBox="0 0 10 10">
        <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" />
      </svg>
      <FrcteesLogo priority />
    </div>
  );
}
