const TOPICS = [
  {
    id: 'keyboard',
    title: 'Keyboard accessibility',
    icon: 'keyboard',
    what: 'Every action works with Tab, Enter, Space, and arrows—no mouse required.',
    why: 'Motor-impaired users and many power users navigate by keyboard only.',
    tip: 'Watch for traps in modals, carousels, and custom widgets.',
  },
  {
    id: 'focus',
    title: 'Focus visibility',
    icon: 'focus',
    what: 'A clear focus ring shows which control is active while tabbing.',
    why: 'Without it, keyboard users lose their place on the page.',
    tip: 'Don’t remove outline unless you ship a stronger :focus-visible style.',
  },
  {
    id: 'color',
    title: 'Color contrast',
    icon: 'contrast',
    what: 'Text and controls meet WCAG contrast ratios against their background.',
    why: 'Low contrast fails low-vision users and bright outdoor screens.',
    tip: 'Also check icons, placeholders, and “disabled-looking” links.',
  },
  {
    id: 'structure',
    title: 'HTML & semantics',
    icon: 'code',
    what: 'Headings, landmarks, language, and meaningful document structure.',
    why: 'Screen readers skim and jump using that structure.',
    tip: 'One h1, logical heading order, and clear main / nav / footer regions.',
  },
  {
    id: 'forms',
    title: 'Forms',
    icon: 'form',
    what: 'Visible labels, clear errors, and keyboard-friendly controls.',
    why: 'Unlabeled fields break assistive tech and raise abandonment.',
    tip: 'Link errors with aria-describedby; don’t rely on color alone.',
  },
  {
    id: 'aria',
    title: 'ARIA & screen readers',
    icon: 'ear',
    what: 'Correct roles, names, and states for custom UI components.',
    why: 'Broken ARIA hides content or announces the wrong thing.',
    tip: 'Prefer native HTML first; add ARIA only when needed.',
  },
  {
    id: 'images',
    title: 'Images & media',
    icon: 'image',
    what: 'Meaningful images have alt text; decorative ones are ignored by AT.',
    why: 'Visual information must still be available without sight.',
    tip: 'Linked images should describe the destination, not just “image”.',
  },
]

export default function TestingGuideView() {
  return (
    <section className="guide-panel" aria-labelledby="guide-heading">
      <header className="guide-hero">
        <p className="guide-eyebrow">Accessibility Guide</p>
        <h2 id="guide-heading">What we check</h2>
        <p>
          Each area below is covered in scans. Read what it means, why it matters, and one practical tip.
        </p>
      </header>

      <ol className="guide-list">
        {TOPICS.map((topic, index) => (
          <li key={topic.id} id={topic.id} className="guide-item">
            <div className="guide-item-mark" aria-hidden="true">
              <span className="guide-index">{String(index + 1).padStart(2, '0')}</span>
              <GuideIcon name={topic.icon} />
            </div>
            <div className="guide-item-body">
              <h3>{topic.title}</h3>
              <div className="guide-points">
                <p><span>What</span> {topic.what}</p>
                <p><span>Why</span> {topic.why}</p>
                <p><span>Tip</span> {topic.tip}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function GuideIcon({ name }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }

  switch (name) {
    case 'keyboard':
      return <svg {...common}><rect x="3" y="7" width="18" height="10" rx="2" /><path d="M7 11h.01M11 11h.01M15 11h.01M7 14h10" /></svg>
    case 'focus':
      return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></svg>
    case 'contrast':
      return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" stroke="none" /></svg>
    case 'code':
      return <svg {...common}><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" /></svg>
    case 'form':
      return <svg {...common}><path d="M8 7h8M8 12h8M8 17h5M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" /></svg>
    case 'ear':
      return <svg {...common}><path d="M6 12a6 6 0 1 1 10 4.5V18a2 2 0 0 1-2 2h-1" /><path d="M10 12a2 2 0 1 1 3.5 1.3" /></svg>
    case 'image':
      return <svg {...common}><rect x="4" y="5" width="16" height="14" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m21 16-4.5-4.5L8 20" /></svg>
    default:
      return <svg {...common}><circle cx="12" cy="12" r="7" /></svg>
  }
}
