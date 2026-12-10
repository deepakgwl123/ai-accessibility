export const NAV_SECTIONS = [
  {
    id: 'audit',
    label: 'Website Audit',
    items: [
      { id: 'dashboard', label: 'Dashboard Overview', icon: 'grid' },
      { id: 'scanner', label: 'Website Scanner', icon: 'scan' },
      { id: 'history', label: 'Scan History', icon: 'clock' },
    ],
  },
  {
    id: 'reports',
    label: 'AI & Reports',
    items: [
      { id: 'testing-guide', label: 'Accessibility Guide', icon: 'guide' },
      { id: 'compliance', label: 'WCAG Compliance', icon: 'shield' },
      { id: 'downloads', label: 'Reports & Downloads', icon: 'download' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    items: [
      { id: 'settings', label: 'Workspace Settings', icon: 'gear' },
    ],
  },
]

export const PAGE_META = {
  dashboard: {
    title: 'Dashboard Overview',
    subtitle: 'Monitor website accessibility health, WCAG compliance, and AI-powered audit insights.',
  },
  scanner: {
    title: 'Website Scanner',
    subtitle: 'Page-Wise multi-URL scan or Full Website Scan across discovered internal pages.',
  },
  history: {
    title: 'Scan History',
    subtitle: 'Reopen past audits without rescanning. Scores and issue lists stay stored on each scan.',
  },
  issues: {
    title: 'Accessibility Issues',
    subtitle: 'Review the merged issue list with severity, category, WCAG criteria, and fix guidance.',
  },
  'testing-guide': {
    title: 'Accessibility Guide',
    subtitle: 'Short explanations of keyboard, focus, contrast, forms, ARIA, structure, and media checks.',
  },
  compliance: {
    title: 'WCAG Compliance',
    subtitle: 'Score, pass rate, and Level A / AA signals from the latest completed audits.',
  },
  downloads: {
    title: 'Reports & Downloads',
    subtitle: 'Export Galaxy-style Excel workbooks for finished scans.',
  },
  settings: {
    title: 'Workspace Settings',
    subtitle: 'Scanner defaults, report branding, and local development options.',
  },
}
