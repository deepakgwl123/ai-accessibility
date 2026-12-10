import PptxGenJS from 'pptxgenjs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const outFile = path.join(__dirname, 'Accessibility-Audit-Tool-Overview.pptx')

const COLORS = {
  purple: '4C2C5C',
  purpleDark: '302038',
  gold: 'FFAA01',
  cream: 'FFF5E6',
  white: 'FFFFFF',
  ink: '221827',
  muted: '6B6270',
  light: 'F7F2F9',
}

const pptx = new PptxGenJS()
pptx.defineLayout({ name: 'WIDE', width: 13.333, height: 7.5 })
pptx.layout = 'WIDE'
pptx.author = 'Galaxy Weblinks'
pptx.title = 'AI-Powered Website Accessibility Audit Tool'
pptx.subject = 'Simple overview of accessibility and our audit tool'

function addFooter(slide, page, total = 6) {
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 7.15, w: 13.333, h: 0.35,
    fill: { color: COLORS.purpleDark },
  })
  slide.addText('Galaxy Weblinks  ·  Access Audit', {
    x: 0.5, y: 7.18, w: 9, h: 0.28,
    fontSize: 11, color: COLORS.cream, fontFace: 'Calibri',
  })
  slide.addText(`${page} / ${total}`, {
    x: 11.5, y: 7.18, w: 1.3, h: 0.28,
    fontSize: 11, color: COLORS.cream, fontFace: 'Calibri', align: 'right',
  })
}

function addTitleBar(slide, title, subtitle) {
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 0, w: 13.333, h: 1.15,
    fill: { color: COLORS.purple },
  })
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 1.15, w: 13.333, h: 0.08,
    fill: { color: COLORS.gold },
  })
  slide.addText(title, {
    x: 0.55, y: 0.22, w: 12.2, h: 0.5,
    fontSize: 28, bold: true, color: COLORS.white, fontFace: 'Calibri',
  })
  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.55, y: 0.7, w: 12.2, h: 0.32,
      fontSize: 14, color: COLORS.cream, fontFace: 'Calibri',
    })
  }
}

// ─── 1. Title ───────────────────────────────────────────────
{
  const slide = pptx.addSlide()
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 0, w: 13.333, h: 7.5,
    fill: { color: COLORS.purpleDark },
  })
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 2.35, w: 13.333, h: 0.1,
    fill: { color: COLORS.gold },
  })
  slide.addText('AI-Powered Website\nAccessibility Audit Tool', {
    x: 0.8, y: 1.0, w: 11.7, h: 1.2,
    fontSize: 40, bold: true, color: COLORS.white, fontFace: 'Calibri',
  })
  slide.addText('A simple guide: what accessibility is, why it matters, and how our tool helps', {
    x: 0.8, y: 2.65, w: 11.5, h: 0.4,
    fontSize: 16, color: COLORS.cream, fontFace: 'Calibri',
  })
  slide.addText('Galaxy Weblinks', {
    x: 0.8, y: 5.9, w: 6, h: 0.35,
    fontSize: 18, bold: true, color: COLORS.gold, fontFace: 'Calibri',
  })
  slide.addText('We check websites for access problems and show clear ways to fix them', {
    x: 0.8, y: 6.3, w: 11, h: 0.35,
    fontSize: 14, color: COLORS.cream, fontFace: 'Calibri',
  })
}

// ─── 2. What is accessibility ───────────────────────────────
{
  const slide = pptx.addSlide()
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 0, w: 13.333, h: 7.5,
    fill: { color: COLORS.light },
  })
  addTitleBar(
    slide,
    'What is Web Accessibility?',
    'It means everyone can use a website — including people with disabilities',
  )

  const pillars = [
    {
      t: 'Easy to see or hear',
      d: 'People can read the content or hear it. Example: images need text, and text must be clear against the background.',
    },
    {
      t: 'Easy to use',
      d: 'People can move around the site with a keyboard or other tools — not only with a mouse.',
    },
    {
      t: 'Easy to understand',
      d: 'Words, forms, and buttons are clear. People know what to do and what happens next.',
    },
    {
      t: 'Works with helpers',
      d: 'The site works with tools like screen readers that speak the page out loud.',
    },
  ]

  pillars.forEach((item, i) => {
    const x = 0.5 + (i % 2) * 6.35
    const y = 1.55 + Math.floor(i / 2) * 2.35
    slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, {
      x, y, w: 6.0, h: 2.1,
      fill: { color: COLORS.white },
      shadow: { type: 'outer', color: '000000', blur: 8, opacity: 0.08, offset: 2 },
      rectRadius: 0.1,
    })
    slide.addShape(pptx.shapes.RECTANGLE, {
      x, y, w: 0.14, h: 2.1,
      fill: { color: COLORS.gold },
    })
    slide.addText(item.t, {
      x: x + 0.4, y: y + 0.35, w: 5.3, h: 0.45,
      fontSize: 22, bold: true, color: COLORS.purple, fontFace: 'Calibri',
    })
    slide.addText(item.d, {
      x: x + 0.4, y: y + 0.95, w: 5.3, h: 0.8,
      fontSize: 15, color: COLORS.ink, fontFace: 'Calibri',
    })
  })
  addFooter(slide, 2)
}

// ─── 3. Why audit ───────────────────────────────────────────
{
  const slide = pptx.addSlide()
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 0, w: 13.333, h: 7.5,
    fill: { color: COLORS.light },
  })
  addTitleBar(
    slide,
    'Why Check a Website for Accessibility?',
    'Many problems are hard to notice by eye — a check finds them early',
  )

  const reasons = [
    {
      n: '01',
      t: 'Include more people',
      d: 'Many people need larger text, a keyboard, or a screen reader. An audit helps them use your site too.',
    },
    {
      n: '02',
      t: 'Stay safe and trusted',
      d: 'Good access reduces legal risk and shows your brand cares about every visitor.',
    },
    {
      n: '03',
      t: 'Better for all users',
      d: 'Clear buttons, labels, and contrast help everyone — on phones, in bright light, or when tired.',
    },
    {
      n: '04',
      t: 'Fix problems before go-live',
      d: 'The tool finds issues like missing image text, empty buttons, or hard-to-read colors before clients complain.',
    },
  ]

  reasons.forEach((item, i) => {
    const y = 1.5 + i * 1.25
    slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, {
      x: 0.5, y, w: 12.3, h: 1.1,
      fill: { color: COLORS.white },
      rectRadius: 0.08,
    })
    slide.addText(item.n, {
      x: 0.7, y: y + 0.28, w: 1.0, h: 0.55,
      fontSize: 24, bold: true, color: COLORS.gold, fontFace: 'Calibri',
    })
    slide.addText(item.t, {
      x: 1.9, y: y + 0.15, w: 10.5, h: 0.35,
      fontSize: 18, bold: true, color: COLORS.purple, fontFace: 'Calibri',
    })
    slide.addText(item.d, {
      x: 1.9, y: y + 0.52, w: 10.5, h: 0.45,
      fontSize: 14, color: COLORS.ink, fontFace: 'Calibri',
    })
  })
  addFooter(slide, 3)
}

// ─── 4. Product features ────────────────────────────────────
{
  const slide = pptx.addSlide()
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 0, w: 13.333, h: 7.5,
    fill: { color: COLORS.light },
  })
  addTitleBar(
    slide,
    'What Our Tool Can Do',
    'Simple steps from scanning a site to downloading a clear Excel report',
  )

  const features = [
    {
      t: 'Page-Wise Scan',
      d: 'Check one page, or a list of pages you choose.',
    },
    {
      t: 'Full Website Scan',
      d: 'Find pages on the site and check many of them in one go.',
    },
    {
      t: 'Several checkers together',
      d: 'We run more than one tool so we catch more kinds of problems.',
    },
    {
      t: 'Easy scores',
      d: 'See a score, pass rate, and how serious each issue is.',
    },
    {
      t: 'Clear fix help',
      d: 'Each issue explains the problem and shows a before / after example.',
    },
    {
      t: 'Excel report',
      d: 'Download a Galaxy-style report you can share with the client.',
    },
  ]

  features.forEach((item, i) => {
    const col = i % 3
    const row = Math.floor(i / 3)
    const x = 0.45 + col * 4.25
    const y = 1.55 + row * 2.5
    slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, {
      x, y, w: 4.05, h: 2.25,
      fill: { color: COLORS.white },
      rectRadius: 0.1,
    })
    slide.addShape(pptx.shapes.RECTANGLE, {
      x, y, w: 4.05, h: 0.12,
      fill: { color: i % 2 === 0 ? COLORS.purple : COLORS.gold },
    })
    slide.addText(item.t, {
      x: x + 0.25, y: y + 0.45, w: 3.55, h: 0.55,
      fontSize: 18, bold: true, color: COLORS.purple, fontFace: 'Calibri',
    })
    slide.addText(item.d, {
      x: x + 0.25, y: y + 1.1, w: 3.55, h: 0.85,
      fontSize: 14, color: COLORS.ink, fontFace: 'Calibri',
    })
  })
  addFooter(slide, 4)
}

// ─── 5. Tools ───────────────────────────────────────────────
{
  const slide = pptx.addSlide()
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 0, w: 13.333, h: 7.5,
    fill: { color: COLORS.light },
  })
  addTitleBar(
    slide,
    'Which Tools Do We Use?',
    'Each tool looks for different problems. We join the results into one report.',
  )

  const tools = [
    {
      t: 'axe-core',
      d: 'Finds common problems like missing image text, form labels, and contrast.',
    },
    {
      t: 'Lighthouse',
      d: 'Gives an accessibility score from 0 to 100 (from Google Chrome tools).',
    },
    {
      t: 'Pa11y',
      d: 'Extra checks on the page HTML — including helpful warnings, not only hard errors.',
    },
    {
      t: 'Keyboard check',
      d: 'Uses the Tab key on the page to see if focus is clear and nothing gets stuck.',
    },
    {
      t: 'Extra page checks',
      d: 'Our own checks for names, structure, and other common website issues.',
    },
    {
      t: 'Excel report',
      d: 'Builds a branded report ready to share with the team or client.',
    },
  ]

  tools.forEach((item, i) => {
    const y = 1.45 + i * 0.85
    slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, {
      x: 0.5, y, w: 12.3, h: 0.75,
      fill: { color: COLORS.white },
      rectRadius: 0.06,
    })
    slide.addShape(pptx.shapes.OVAL, {
      x: 0.75, y: y + 0.2, w: 0.35, h: 0.35,
      fill: { color: COLORS.gold },
    })
    slide.addText(item.t, {
      x: 1.4, y: y + 0.12, w: 3.4, h: 0.5,
      fontSize: 16, bold: true, color: COLORS.purple, fontFace: 'Calibri', valign: 'middle',
    })
    slide.addText(item.d, {
      x: 4.9, y: y + 0.12, w: 7.6, h: 0.5,
      fontSize: 14, color: COLORS.ink, fontFace: 'Calibri', valign: 'middle',
    })
  })
  addFooter(slide, 5)
}

// ─── 6. WCAG versions ───────────────────────────────────────
{
  const slide = pptx.addSlide()
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0, y: 0, w: 13.333, h: 7.5,
    fill: { color: COLORS.light },
  })
  addTitleBar(
    slide,
    'Which Accessibility Rules Do We Follow?',
    'WCAG is the world standard for website access. Here is the simple version.',
  )

  slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, {
    x: 0.5, y: 1.55, w: 6.0, h: 5.1,
    fill: { color: COLORS.white },
    rectRadius: 0.1,
  })
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 0.5, y: 1.55, w: 6.0, h: 0.7,
    fill: { color: COLORS.purple },
  })
  slide.addText('Latest rule book today', {
    x: 0.75, y: 1.7, w: 5.5, h: 0.4,
    fontSize: 18, bold: true, color: COLORS.white, fontFace: 'Calibri',
  })
  slide.addText([
    { text: 'WCAG 2.2', options: { bold: true, breakLine: true } },
    { text: 'This is the newest official guide (from 2023). It builds on the older 2.1 rules and adds a few more, like better focus and button size.', options: { breakLine: true } },
    { text: '', options: { breakLine: true } },
    { text: 'Level AA', options: { bold: true, breakLine: true } },
    { text: 'Most companies and laws aim for Level AA. It is the middle level — strong enough for real use, without being the hardest level.', options: { breakLine: false } },
  ], {
    x: 0.8, y: 2.5, w: 5.4, h: 3.8,
    fontSize: 15, color: COLORS.ink, fontFace: 'Calibri', paraSpacingAfter: 8,
  })

  slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, {
    x: 6.85, y: 1.55, w: 6.0, h: 5.1,
    fill: { color: COLORS.white },
    rectRadius: 0.1,
  })
  slide.addShape(pptx.shapes.RECTANGLE, {
    x: 6.85, y: 1.55, w: 6.0, h: 0.7,
    fill: { color: COLORS.gold },
  })
  slide.addText('What our tool checks', {
    x: 7.1, y: 1.7, w: 5.5, h: 0.4,
    fontSize: 18, bold: true, color: COLORS.purpleDark, fontFace: 'Calibri',
  })
  slide.addText([
    { text: 'WCAG 2.2  ·  Level A and AA', options: { bold: true, breakLine: true } },
    { text: 'Our main checker (axe-core) looks at rules from WCAG 2.0, 2.1, and 2.2 at Levels A and AA — so we cover the latest standard.', options: { breakLine: true } },
    { text: '', options: { breakLine: true } },
    { text: 'On the Excel report', options: { bold: true, breakLine: true } },
    { text: 'We label the report as WCAG 2.2 AA — the latest version — so clients see the current standard clearly.', options: { breakLine: false } },
  ], {
    x: 7.15, y: 2.5, w: 5.4, h: 3.8,
    fontSize: 15, color: COLORS.ink, fontFace: 'Calibri', paraSpacingAfter: 8,
  })
  addFooter(slide, 6)
}

await pptx.writeFile({ fileName: outFile })
console.log(`Wrote ${outFile}`)
