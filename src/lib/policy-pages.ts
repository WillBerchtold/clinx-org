/**
 * The side panel of the two policy pages (Privacy and security, Terms of use): the way back to the home
 * page, the two policies with the current one marked, and the parts of the page (STANDARD.md, D3).
 */

/** One part of a policy page: its section id and its heading. */
export interface PolicyPart {
  id: string;
  title: string;
}

const POLICIES = [
  { href: '/privacy/', label: 'Privacy and security' },
  { href: '/terms/', label: 'Terms of use' },
] as const;

/** The KSideNav props for the policy page at `path`, listing `parts` under "On this page". */
export function policySide(path: string, parts: readonly PolicyPart[]) {
  return {
    back: { href: '/', label: 'ClinX' },
    groups: [
      { label: 'Policies', links: POLICIES.map((p) => ({ href: p.href, label: p.label, current: p.href === path })) },
      { label: 'On this page', links: parts.map((p) => ({ href: `#${p.id}`, label: p.title })) },
    ],
  };
}
