import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useWorkspace } from "../api/workspace";
import { Avatar, Brand, DemoBanner, Icon } from "./Elements";

interface ShellProps {
  children: ReactNode;
  onSelect: (id: string | null) => void;
  onReset: () => void;
}

export function AppShell({ children, onSelect, onReset }: ShellProps) {
  const { demo, identity } = useWorkspace();
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setExpanded(false);
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }, [pathname, identity?.id]);

  return <div className="shell" onKeyDown={event => {
    if (expanded && event.key === "Escape") {
      setExpanded(false);
      toggle.current?.focus();
    }
  }}>
    <button className="skip" onClick={() => content.current?.focus()}>Skip to content</button>
    <aside className="sidebar">
      <div className="sidebar-head">
        <Link to="/" onClick={() => setExpanded(false)}><Brand /></Link>
        <button className="menu" ref={toggle} aria-label="Toggle navigation" aria-controls="side-menu"
          aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <Icon name={expanded ? "close" : "menu"} />
        </button>
      </div>
      <div id="side-menu" className={expanded ? "expanded" : ""}>
        <nav aria-label="Workspace" onClick={() => setExpanded(false)}>
          <h2>Workspace</h2>
          <NavLink to="/" end><Icon name="overview" />Overview</NavLink>
          <NavLink to="/handovers"><Icon name="folder" />Handovers</NavLink>
          <h2>Intelligence</h2>
          <NavLink to="/knowledge-debt"><Icon name="chart" />Knowledge Debt</NavLink>
          <NavLink to="/simulator"><Icon name="graduation" />Graduation Impact Simulator</NavLink>
        </nav>
        <div className="side-bottom">
          <p>People graduate.<br />Knowledge shouldn't.</p>
          {demo && <button onClick={() => { setExpanded(false); onReset(); }}><Icon name="reset" />Reset demo data</button>}
          {identity && <button onClick={() => onSelect(null)}><Icon name="logout" />Sign out</button>}
        </div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="org"><Icon name="team" />{demo?.organisation ?? "Handover Vault"}</div>
        {demo && <DemoBanner />}
        {identity && demo ? (
          <label className="profile">
            <Avatar name={identity.name} />
            <span>{identity.name}<small>{identity.role}</small></span>
            <Icon name="down" size={16} />
            <select aria-label="Switch demo identity" value={identity.id} onChange={e => onSelect(e.target.value)}>
              {demo.members.map(m => <option key={m.id} value={m.id}>{m.name} · {m.role}</option>)}
            </select>
          </label>
        ) : identity && <div className="profile live-profile">
          <Avatar name={identity.name} />
          <span>{identity.name}</span>
        </div>}
      </header>
      <div className="content" ref={content} tabIndex={-1}>{children}</div>
    </div>
  </div>;
}
