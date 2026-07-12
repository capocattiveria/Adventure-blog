import { SocialLink } from '@/lib/siteConfig';

const PLATFORM_LABELS: Record<string, string> = {
  github: 'GitHub',
  twitter: 'Twitter',
  x: 'X',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  twitch: 'Twitch',
  strava: 'Strava',
  email: 'Email',
  mail: 'Email',
  rss: 'RSS',
};

// One platform's icon, drawn from the Feather Icons set (MIT-licensed
// stroke icons) to match the visual language of blog.capocattiveria.cc.
// An unrecognized platform still gets a link, just with a generic globe
// icon instead of a platform-specific mark.
function Icon({ platform }: { platform: string }) {
  const svgProps = {
    viewBox: '0 0 24 24',
    width: 22,
    height: 22,
    'aria-hidden': true,
  } as const;
  const strokeProps = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (platform) {
    case 'github':
      return (
        <svg {...svgProps} {...strokeProps}>
          <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
        </svg>
      );
    case 'twitter':
    case 'x':
      return (
        <svg {...svgProps} {...strokeProps}>
          <path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg {...svgProps} {...strokeProps}>
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.5" y2="6.5" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg {...svgProps} {...strokeProps}>
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect x="2" y="9" width="4" height="12" />
          <circle cx="4" cy="4" r="2" />
        </svg>
      );
    case 'youtube':
      return (
        <svg {...svgProps} {...strokeProps}>
          <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33Z" />
          <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
        </svg>
      );
    case 'twitch':
      return (
        <svg {...svgProps} {...strokeProps}>
          <path d="M21 2H3v16h5v4l4-4h5l4-4V2zm-10 9V7m5 4V7" />
        </svg>
      );
    case 'strava':
      return (
        <svg {...svgProps} fill="currentColor">
          <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
        </svg>
      );
    case 'email':
    case 'mail':
      return (
        <svg {...svgProps} {...strokeProps}>
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      );
    case 'rss':
      return (
        <svg {...svgProps} {...strokeProps}>
          <path d="M4 11a9 9 0 0 1 9 9" />
          <path d="M4 4a16 16 0 0 1 16 16" />
          <circle cx="5" cy="19" r="1" />
        </svg>
      );
    default:
      return (
        <svg {...svgProps} {...strokeProps}>
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      );
  }
}

// Row of icon links shown below the homepage intro, configured via
// site.yaml's `socials` list — same idea as the social icons under the
// welcome text on blog.capocattiveria.cc. Renders nothing when no socials
// are configured. mailto:/relative URLs open in the same tab; http(s) ones
// open in a new tab since they navigate away from the site.
export default function SocialLinks({ socials }: { socials: SocialLink[] }) {
  if (socials.length === 0) return null;

  return (
    <div className="social-links">
      {socials.map((s) => {
        const isExternal = s.url.startsWith('http://') || s.url.startsWith('https://');
        const label = PLATFORM_LABELS[s.platform] ?? s.platform;
        return (
          <a
            key={`${s.platform}-${s.url}`}
            href={s.url}
            title={label}
            aria-label={label}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
          >
            <Icon platform={s.platform} />
          </a>
        );
      })}
    </div>
  );
}
