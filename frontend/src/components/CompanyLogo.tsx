interface CompanyLogoProps {
  alt: string;
  className?: string;
}

export function CompanyLogo({ alt, className = "company-logo" }: CompanyLogoProps) {
  return <img className={className} src="/firlefanz.gif" alt={alt} />;
}
