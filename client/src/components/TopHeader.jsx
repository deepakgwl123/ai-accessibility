export default function TopHeader({ title, subtitle, onMenu }) {
  return (
    <header className="app-header">
      <div className="header-copy">
        <button type="button" className="menu-button" onClick={onMenu} aria-label="Open navigation">
          <span />
          <span />
          <span />
        </button>
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </div>
    </header>
  )
}
