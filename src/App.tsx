import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Bell, Bookmark, Check, CheckCircle2, ChevronDown,
  ChevronRight, CircleDollarSign, Clock3, FileText, HeartHandshake, LifeBuoy,
  LockKeyhole, Menu, MessageCircle, Moon, Search, ShieldCheck,
  SlidersHorizontal, Sparkles, Sun, X,
} from 'lucide-react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { categories, demoRequests, type DemoRequest } from './data';
import { PublicPage, WorkspacePage } from './AdditionalPages';
import { apiConfigured, apiLogout, apiRequest } from './lib/api';
import { ApiAuth, ConnectedRequestForm, LiveApplicant } from './ConnectedScreens';

type Role = 'applicant' | 'helper' | 'admin' | null;
type ContactRequest = {
  id: string;
  requestId: string;
  title: string;
  alias: string;
  status: 'Pending' | 'Approved' | 'Declined';
  sharedChannels: string[];
};

function readRole(): Role {
  if (apiConfigured) return null;
  const stored = localStorage.getItem('ubuntu-aid-demo-role');
  return stored === 'applicant' || stored === 'helper' || stored === 'admin' ? stored : null;
}
function readSaved(): string[] {
  if (apiConfigured) return [];
  try { return JSON.parse(localStorage.getItem('ubuntu-aid-demo-saved') || '[]') as string[]; }
  catch { return []; }
}
const money = (value: number) => `KSh ${value.toLocaleString('en-KE')}`;
const roleHome = (role: Role) => role === 'applicant' ? '/applicant' : role === 'helper' ? '/helper' : role === 'admin' ? '/admin' : '/';

export default function App() {
  const [role, setRole] = useState<Role>(readRole);
  const [saved, setSaved] = useState<string[]>(readSaved);
  const [requests, setRequests] = useState<DemoRequest[]>(demoRequests);
  const [contactRequests, setContactRequests] = useState<ContactRequest[]>([]);
  const [dark, setDark] = useState(() => localStorage.getItem('ubuntu-aid-theme') === 'dark');
  const [toast, setToast] = useState('');
  const [contactFor, setContactFor] = useState<DemoRequest | null>(null);
  const [newRequests, setNewRequests] = useState<DemoRequest[]>([]);
  const [apiRequests, setApiRequests] = useState<DemoRequest[]>([]);
  const [apiCategoryIds, setApiCategoryIds] = useState<Record<string, string>>({});
  const [apiLoadError, setApiLoadError] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!apiConfigured) return;
    let active = true;
    type Category = { id: string; name: string };
    type PublicRequest = { id: string; category_id: string; title: string; description: string; amount_kes: number; broad_region?: string | null; status: string };
    const savedPromise = role === 'helper' ? apiRequest<{ id: string }[]>('/saved-requests') : Promise.resolve([] as { id: string }[]);
    Promise.all([apiRequest<Category[]>('/categories'), apiRequest<PublicRequest[]>('/requests'), savedPromise])
      .then(([apiCategories, rows, savedRows]) => {
        if (!active) return;
        setApiCategoryIds(Object.fromEntries(apiCategories.map((item) => [item.name, item.id])));
        setApiRequests(rows.map((item) => ({ id: item.id, category: apiCategories.find((category) => category.id === item.category_id)?.name ?? 'Assistance', title: item.title, alias: 'Anonymous Applicant', region: item.broad_region || 'Location not shown', amount: item.amount_kes, excerpt: item.description, status: item.status === 'approved' ? 'Published' : 'Under review' })));
        setSaved(savedRows.map((item) => item.id));
        setApiLoadError('');
      })
      .catch((error: unknown) => { if (active) setApiLoadError(error instanceof Error ? error.message : 'The service could not be reached.'); });
    return () => { active = false; };
  }, [role]);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3200);
  };
  const changeRole = (next: Role) => {
    setRole(next);
    if (!apiConfigured) {
      if (next) localStorage.setItem('ubuntu-aid-demo-role', next);
      else localStorage.removeItem('ubuntu-aid-demo-role');
    }
    navigate(roleHome(next));
  };
  const toggleSave = async (id: string) => {
    const wasSaved = saved.includes(id);
    if (apiConfigured && role !== 'helper') {
      notify('Sign in with a helper account to save requests.');
      navigate('/login');
      return;
    }
    if (apiConfigured) {
      try {
        await apiRequest(`/saved-requests/${encodeURIComponent(id)}`, { method: wasSaved ? 'DELETE' : 'POST' });
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not save this request.');
        return;
      }
    }
    const updated = wasSaved ? saved.filter((item) => item !== id) : [...saved, id];
    setSaved(updated);
    if (!apiConfigured) localStorage.setItem('ubuntu-aid-demo-saved', JSON.stringify(updated));
    notify(apiConfigured ? (wasSaved ? 'Request removed from your saved list.' : 'Request saved to your account.') : (wasSaved ? 'Removed from your saved examples.' : 'Saved to your demo list.'));
  };
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem('ubuntu-aid-theme', next ? 'dark' : 'light');
  };
  const addRequest = (request: DemoRequest) => {
    if (apiConfigured) {
      notify('Request submitted to the configured API. Refresh your applicant workspace to see its server status.');
    } else {
      setNewRequests((current) => [request, ...current]);
      setRequests((current) => [request, ...current]);
      notify('Draft saved in this browser only. It has not been submitted to a service.');
    }
    navigate('/applicant');
  };
  const approveRequest = (id: string) => {
    setRequests((current) => current.map((request) => request.id === id ? { ...request, status: 'Published' } : request));
    notify('Demo status updated. No real story was published.');
  };
  const addContactRequest = (request: DemoRequest) => {
    setContactRequests((current) => [{ id: `contact-${Date.now()}`, requestId: request.id, title: request.title, alias: request.alias, status: 'Pending', sharedChannels: [] }, ...current]);
    notify('Demo contact request added to the applicant workspace in this browser only.');
  };
  const handleContact = async (request: DemoRequest) => {
    if (apiConfigured) {
      if (role !== 'helper') {
        notify('Sign in as a helper before submitting a contact request. No details have been shared.');
        navigate('/login');
        return;
      }
      try {
        await apiRequest('/contact-requests', { method: 'POST', body: JSON.stringify({ request_id: request.id }) });
        notify('Contact request sent. The applicant must explicitly approve a channel before any contact is shared.');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not send the contact request.');
      }
      return;
    }
    setContactFor(request);
  };
  const signOut = async () => {
    try { await apiLogout(); }
    catch { /* Clear the in-memory session and return to the public site even if the service is offline. */ }
    setRole(null);
    navigate('/');
    notify('You have been signed out.');
  };
  const resolveContactRequest = (id: string, status: ContactRequest['status'], sharedChannels: string[] = []) => {
    setContactRequests((current) => current.map((item) => item.id === id ? { ...item, status, sharedChannels } : item));
    notify(status === 'Approved' ? `Demo consent recorded for ${sharedChannels.join(' and ')}. No contact details were disclosed.` : 'Demo contact request declined.');
  };
  const allRequests = useMemo(() => apiConfigured ? apiRequests : [...newRequests, ...demoRequests], [newRequests, apiRequests]);
  const currentPage = location.pathname;
  const workspacePage = (requiredRole: 'applicant' | 'helper' | 'admin', title: string, description: string) => role === requiredRole
    ? <WorkspacePage area={requiredRole === 'admin' ? 'Administration' : requiredRole === 'applicant' ? 'Applicant' : 'Helper'} title={title} description={description} back={roleHome(role)} />
    : <Navigate to="/login" replace />;

  return (
    <div className={dark ? 'app dark' : 'app'}>
      <div className="demo-ribbon"><span className="demo-dot" />{apiConfigured ? 'API CONFIGURED · Server-backed actions enabled where implemented; verify deployment before real use' : 'DEMONSTRATION ENVIRONMENT · No real accounts, donations, or applicant records'}{apiLoadError && <span className="ribbon-divider"> · API: {apiLoadError}</span>}</div>
      <Header role={role} onRole={changeRole} dark={dark} onTheme={toggleTheme} demoMode={!apiConfigured} onLogout={signOut} />
      <main id="main-content">
        <Routes>
          <Route path="/" element={<Home requests={allRequests} />} />
          <Route path="/discover" element={<Discover requests={allRequests} saved={saved} canSave={!apiConfigured || role === 'helper'} onSave={toggleSave} onContact={handleContact} />} />
          <Route path="/requests/:id" element={<RequestDetail requests={allRequests} onContact={handleContact} />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/about" element={<About />} />
          <Route path="/categories" element={<PublicPage kind="categories" />} />
          <Route path="/success-stories" element={<PublicPage kind="success-stories" />} />
          <Route path="/contact" element={<PublicPage kind="contact" />} />
          <Route path="/faq" element={<PublicPage kind="faq" />} />
          <Route path="/privacy" element={<PublicPage kind="privacy" />} />
          <Route path="/terms" element={<PublicPage kind="terms" />} />
          <Route path="/login" element={<Auth onRole={changeRole} mode="login" />} />
          <Route path="/register" element={<Auth onRole={changeRole} mode="register" />} />
          <Route path="/forgot-password" element={<PublicPage kind="forgot-password" />} />
          <Route path="/verify-email" element={<PublicPage kind="verify-email" />} />
          <Route path="/identity-verification" element={<PublicPage kind="identity-verification" />} />
          <Route path="/applicant" element={role === 'applicant' ? (apiConfigured ? <LiveApplicant onCreate={() => navigate('/requests/new')} /> : <Applicant requests={requests.filter((item) => item.id.startsWith('user-'))} contactRequests={contactRequests} onResolveContact={resolveContactRequest} onCreate={() => navigate('/requests/new')} />) : <Navigate to="/login" replace />} />
          <Route path="/requests/new" element={role === 'applicant' ? (apiConfigured ? <ConnectedRequestForm onCreate={addRequest} categoryIds={apiCategoryIds} /> : <NewRequest onCreate={addRequest} />) : <Navigate to="/login" replace />} />
          <Route path="/applicant/requests" element={workspacePage('applicant', 'My requests', 'Review your assistance applications, status, and public-story choices.')} />
          <Route path="/applicant/requests/:id/edit" element={workspacePage('applicant', 'Edit request', 'Update an application after checking your information and privacy choices.')} />
          <Route path="/applicant/messages" element={workspacePage('applicant', 'Private messages', 'Communicate without exposing personal contact details.')} />
          <Route path="/applicant/contact-requests" element={workspacePage('applicant', 'Contact requests', 'Approve or decline each request and select exactly which channel may be shared.')} />
          <Route path="/applicant/assistance" element={workspacePage('applicant', 'Assistance received', 'Record direct assistance only after your confirmation; direct transfers are not held or guaranteed by Ubuntu Aid.')} />
          <Route path="/applicant/notifications" element={workspacePage('applicant', 'Notifications', 'Review account and request updates.')} />
          <Route path="/applicant/settings" element={workspacePage('applicant', 'Account settings', 'Manage privacy, contact, and account preferences.')} />
          <Route path="/helper" element={role === 'helper' ? <Helper requests={allRequests} saved={saved} onSave={toggleSave} onContact={handleContact} /> : <Navigate to="/login" replace />} />
          <Route path="/helper/discover" element={<Navigate to="/discover" replace />} />
          <Route path="/helper/saved" element={workspacePage('helper', 'Saved requests', 'Revisit requests you chose to follow.')} />
          <Route path="/helper/donations" element={workspacePage('helper', 'Donations', 'Donation initiation is unavailable until the licensed payment arrangement and provider verification are in place.')} />
          <Route path="/helper/donation-history" element={workspacePage('helper', 'Donation history', 'Only provider-verified donation records belong here; this demo has no donation data.')} />
          <Route path="/helper/messages" element={workspacePage('helper', 'Private messages', 'Contact people only through the platform’s consent-led private messaging.')} />
          <Route path="/helper/notifications" element={workspacePage('helper', 'Notifications', 'Review updates for requests you follow.')} />
          <Route path="/helper/settings" element={workspacePage('helper', 'Account settings', 'Manage your account and notification preferences.')} />
          <Route path="/admin" element={role === 'admin' ? (apiConfigured ? <WorkspacePage area="Administration" title="Administrator overview" description="Administrator reporting is not yet wired to the client; the API still enforces administrative authorization." back="/" /> : <Admin requests={requests} onApprove={approveRequest} />) : <Navigate to="/login" replace />} />
          <Route path="/admin/users" element={workspacePage('admin', 'User management', 'Manage accounts with server-side administrator authorization and an auditable record.')} />
          <Route path="/admin/verifications" element={workspacePage('admin', 'Applicant verification', 'Review identity evidence privately; never expose documents on public pages.')} />
          <Route path="/admin/requests" element={workspacePage('admin', 'Request moderation', 'Review stories and applicant consent before publication.')} />
          <Route path="/admin/donations" element={workspacePage('admin', 'Donation management', 'View provider-verified donations and separate fee, refund, and disbursement records.')} />
          <Route path="/admin/reconciliation" element={workspacePage('admin', 'Payment reconciliation', 'Reconcile callbacks and provider status; initiation alone never means successful payment.')} />
          <Route path="/admin/reports" element={workspacePage('admin', 'Reports and analytics', 'Access aggregate operational reports without exposing unnecessary personal data.')} />
          <Route path="/admin/categories" element={workspacePage('admin', 'Categories management', 'Manage the request categories available to applicants.')} />
          <Route path="/admin/complaints" element={workspacePage('admin', 'Complaints and reports', 'Investigate complaints with restricted access and audit logging.')} />
          <Route path="/admin/settings" element={workspacePage('admin', 'System settings', 'Review operational settings and campaign policies.')} />
          <Route path="/admin/audit-logs" element={workspacePage('admin', 'Audit logs', 'Review immutable records of sensitive administrative actions.')} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      {toast && <div className="toast" role="status"><CheckCircle2 size={18} />{toast}<button onClick={() => setToast('')} aria-label="Dismiss notification"><X size={16} /></button></div>}
      {contactFor && !apiConfigured && <ContactModal request={contactFor} onClose={() => setContactFor(null)} onNotify={notify} onSubmit={addContactRequest} />}
      {currentPage === '/admin' && role === 'admin' && <span className="admin-session-tag"><ShieldCheck size={13} /> DEMO ADMIN VIEW</span>}
    </div>
  );
}

function Header({ role, onRole, dark, onTheme, demoMode, onLogout }: { role: Role; onRole: (role: Role) => void; dark: boolean; onTheme: () => void; demoMode: boolean; onLogout: () => void | Promise<void> }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);
  return <header className="site-header">
    <div className="nav-shell">
      <Link to="/" className="brand" aria-label="Ubuntu Aid home" onClick={close}>
        <span className="brand-mark"><span>U</span></span><span className="brand-name">ubuntu<span>aid</span></span>
      </Link>
      <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'} aria-label="Main navigation">
        <Link to="/" onClick={close}>Home</Link><Link to="/discover" onClick={close}>Discover requests</Link><Link to="/categories" onClick={close}>Categories</Link><Link to="/how-it-works" onClick={close}>How it works</Link><Link to="/about" onClick={close}>Our mission</Link>
        <div className="mobile-nav-cta"><Link className="button button-outline" to="/login" onClick={close}>Sign in</Link><Link className="button button-primary" to="/register" onClick={close}>Join the community <ArrowRight size={15} /></Link></div>
      </nav>
      <div className="nav-actions"><button className="icon-button theme-toggle" onClick={onTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
        {role ? demoMode ? <div className="role-menu"><span className="role-label">Demo view</span><select value={role} onChange={(event) => onRole(event.target.value as Role)} aria-label="Switch demonstration role"><option value="applicant">Applicant</option><option value="helper">Helper</option><option value="admin">Administrator</option></select></div> : <div className="role-menu"><span className="role-label">Signed in · {role}</span><button className="small-action" onClick={() => void onLogout()}>Sign out</button></div> : <><Link className="nav-login" to="/login">Sign in</Link><Link className="button button-primary nav-join" to="/register">Join the community <ArrowRight size={15} /></Link></>}
        <button className="icon-button mobile-menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>{menuOpen ? <X size={21} /> : <Menu size={21} />}</button>
      </div>
    </div>
  </header>;
}

function Eyebrow({ children }: { children: React.ReactNode }) { return <div className="eyebrow"><span className="eyebrow-line" />{children}</div>; }
function DemoTag() { return <span className="demo-tag">{apiConfigured ? 'API-published request' : 'Illustrative demo'}</span>; }
function RequestCard({ request, saved, onSave, onContact }: { request: DemoRequest; saved?: boolean; onSave?: () => void; onContact?: () => void }) {
  return <article className="request-card">
    <div className="request-card-top"><span className="category-pill">{request.category}</span>{onSave && <button className={saved ? 'save-button is-saved' : 'save-button'} onClick={onSave} aria-label={saved ? 'Remove saved request' : 'Save request'}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'} /></button>}</div>
    <DemoTag /><h3><Link to={`/requests/${request.id}`}>{request.title}</Link></h3>
    <div className="request-identity"><span className="avatar-placeholder">{request.alias.startsWith('A Student') ? 'S' : request.alias.startsWith('A Parent') ? 'P' : 'A'}</span><span><strong>{request.alias}</strong><small><span className="location-dot" />{request.region}</small></span></div>
    <p className="request-excerpt">{request.excerpt}</p>
    <div className="request-amount-row"><span>Requested amount</span><strong>{money(request.amount)}</strong></div>
    <div className="card-actions"><Link className="text-link" to={`/requests/${request.id}`}>Read story <ArrowRight size={15} /></Link>{onContact && <button className="quiet-contact" onClick={onContact}><MessageCircle size={14} /> Express interest</button>}</div>
  </article>;
}

function Home({ requests }: { requests: DemoRequest[] }) {
  return <>
    <section className="hero section-wrap">
      <div className="hero-copy"><Eyebrow>A community built on care</Eyebrow><h1>Someone out there can <em>change your story.</em></h1><p className="hero-lede">Share your challenges anonymously. Discover compassionate people who are willing to help. Together, we can make life a little easier for someone.</p>
        <div className="hero-actions"><Link className="button button-primary button-large" to="/register">Share your story <ArrowRight size={17} /></Link><Link className="button button-light button-large" to="/discover">Help someone today <ArrowUpRight size={17} /></Link></div>
        <div className="hero-trust"><span className="trust-icon"><LockKeyhole size={16} /></span><span><strong>Your privacy comes first.</strong><small>Personal details stay private until you choose to share them.</small></span></div>
      </div>
      <div className="hero-art" aria-label="A simple illustration of community and care">
        <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-leaf leaf-a" /><div className="art-leaf leaf-b" /><div className="art-center"><HeartHandshake size={59} strokeWidth={1.25} /><span>Care moves<br />us forward</span></div>
        <div className="art-note art-note-top"><span className="note-symbol"><ShieldCheck size={17} /></span><span><strong>Privacy by design</strong><small>Stories stay anonymous</small></span></div>
        <div className="art-note art-note-bottom"><span className="note-symbol note-gold"><Sparkles size={17} /></span><span><strong>Small acts matter</strong><small>Every connection begins with care</small></span></div>
        <div className="art-stamp">HUMANITY<br />IN ACTION</div>
      </div>
    </section>
    <section className="principles-strip"><div className="section-wrap principles-inner"><div><span className="principle-icon"><ShieldCheck /></span><span><strong>Privacy at the heart</strong><small>Stories shared anonymously</small></span></div><div><span className="principle-icon"><HeartHandshake /></span><span><strong>People before process</strong><small>Help offered with dignity</small></span></div><div><span className="principle-icon"><LockKeyhole /></span><span><strong>Consent always</strong><small>You decide what to share</small></span></div></div></section>
    <section className="section-wrap section-space"><div className="section-heading"><div><Eyebrow>Discover a way to help</Eyebrow><h2>Every story deserves <em>to be heard.</em></h2><p>{apiConfigured ? 'Browse anonymous request records published by the configured API.' : 'Explore illustrative examples of how a community can come together.'}</p></div><Link className="text-link section-view-all" to="/discover">Explore requests <ArrowRight size={16} /></Link></div>
      {!apiConfigured && <div className="demo-disclaimer"><ShieldCheck size={17} /><span><strong>These are demonstration examples.</strong> They do not represent real people, requests, or fundraising activity.</span></div>}
      {requests.length ? <div className="request-grid">{requests.slice(0, 3).map((request) => <RequestCard key={request.id} request={request} />)}</div> : <div className="empty-state compact"><h3>No published requests yet</h3><p>Only approved anonymous records returned by the API will appear here.</p></div>}
      <div className="center-cta"><Link className="button button-outline" to="/discover">Browse all examples <ArrowRight size={16} /></Link></div>
    </section>
    <section className="process-section"><div className="section-wrap process-layout"><div className="process-intro"><Eyebrow>Simple, thoughtful, human</Eyebrow><h2>Support that starts<br />with <em>understanding.</em></h2><p>Ubuntu Aid is designed to help people share their needs with dignity and make safe, consent-led connections.</p><Link className="text-link" to="/how-it-works">See how it works <ArrowRight size={16} /></Link></div><div className="process-steps"><Step number="01" title="Share your story" text="Applicants can prepare a request and choose what to share publicly." icon={<FileText />} /><Step number="02" title="We review with care" text="In a live service, a private review would happen before a story is published." icon={<ShieldCheck />} /><Step number="03" title="Connect by consent" text="Helpers express interest; applicants decide whether to share contact details." icon={<HeartHandshake />} /></div></div></section>
    <section className="section-wrap closing-cta"><div className="closing-ornament"><HeartHandshake size={33} /></div><div><Eyebrow>Care makes a difference</Eyebrow><h2>A little kindness can go <em>a long way.</em></h2><p>Whether you need a hand or are ready to offer one, begin with a thoughtful connection.</p></div><div className="closing-actions"><Link className="button button-primary" to="/register">Join the community <ArrowRight size={16} /></Link><Link className="text-link" to="/discover">Explore examples first</Link></div></section>
  </>;
}
function Step({ number, title, text, icon }: { number: string; title: string; text: string; icon: React.ReactNode }) { return <div className="process-step"><span className="step-number">{number}</span><span className="step-icon">{icon}</span><div><h3>{title}</h3><p>{text}</p></div><ChevronRight className="step-chevron" size={18} /></div>; }

function Discover({ requests, saved, canSave, onSave, onContact }: { requests: DemoRequest[]; saved: string[]; canSave: boolean; onSave: (id: string) => void; onContact: (request: DemoRequest) => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All categories');
  const [sort, setSort] = useState('recent');
  const filtered = useMemo(() => requests.filter((request) => {
    const matchesText = `${request.title} ${request.alias} ${request.category} ${request.region}`.toLowerCase().includes(query.toLowerCase());
    return matchesText && (category === 'All categories' || request.category === category) && request.status === 'Published';
  }).sort((a, b) => sort === 'amount' ? a.amount - b.amount : a.title.localeCompare(b.title)), [requests, query, category, sort]);
  return <div className="page-wrap section-wrap"><PageIntro eyebrow="Discover requests" title={<>A chance to show <em>you care.</em></>} description={apiConfigured ? "Browse anonymous requests approved by moderators in the configured API." : "Browse anonymous illustrative examples. In a live service, requests would be privately reviewed before publication."} />
    {!apiConfigured && <div className="demo-disclaimer"><ShieldCheck size={17} /><span><strong>Development demo only.</strong> No people, donations, or fundraising activity shown here are real.</span></div>}
    <div className="filter-bar"><label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search stories or categories" aria-label="Search requests" /></label><label className="select-field"><SlidersHorizontal size={16} /><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">{categories.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></label><label className="select-field sort-select"><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort requests"><option value="recent">Sort: Featured</option><option value="amount">Amount: lowest first</option><option value="title">Title: A to Z</option></select><ChevronDown size={15} /></label></div>
    <div className="results-meta"><span><strong>{filtered.length}</strong> {apiConfigured ? (filtered.length === 1 ? 'published request' : 'published requests') : (filtered.length === 1 ? 'illustrative example' : 'illustrative examples')}</span><span>Anonymous identities · broad regions only</span></div>
    {filtered.length ? <div className="request-grid">{filtered.map((request) => <RequestCard key={request.id} request={request} saved={saved.includes(request.id)} onSave={canSave ? () => onSave(request.id) : undefined} onContact={() => onContact(request)} />)}</div> : <div className="empty-state"><span className="empty-icon"><Search /></span><h3>{apiConfigured ? 'No published requests match those filters' : 'No examples match those filters'}</h3><p>Try another category or search term.</p><button className="button button-outline" onClick={() => { setCategory('All categories'); setQuery(''); }}>Clear filters</button></div>}
    <div className="privacy-callout"><span className="callout-icon"><LockKeyhole /></span><div><h3>Private by default. Shared by choice.</h3><p>Applicant contact details and supporting documents are never shown on public stories. {apiConfigured ? 'The public API response omits personal contact details and private documents.' : 'In this demo, no real contact information is collected or shared.'}</p></div></div>
  </div>;
}
function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: React.ReactNode; description: string }) { return <div className="page-intro"><Eyebrow>{eyebrow}</Eyebrow><h1>{title}</h1><p>{description}</p></div>; }

function RequestDetail({ requests, onContact }: { requests: DemoRequest[]; onContact: (request: DemoRequest) => void }) {
  const { id } = useParams();
  const request = requests.find((item) => item.id === id);
  if (!request) return <NotFound />;
  return <div className="section-wrap detail-layout"><div><Link to="/discover" className="back-link">← Back to examples</Link><span className="category-pill detail-category">{request.category}</span><DemoTag /><h1>{request.title}</h1><div className="detail-identity"><span className="avatar-placeholder large-avatar">A</span><span><strong>{request.alias}</strong><small>{request.region}</small></span><span className="verified-label"><ShieldCheck size={14} /> Demo profile</span></div><div className="detail-story"><h2>The story</h2><p>{request.excerpt}</p><p>{apiConfigured ? 'This public API response contains an anonymous request only. Applicant contact details, identity data, and private supporting evidence are not returned.' : 'This page uses synthetic copy to show how an anonymous request could appear. In a live product, the applicant would be verified privately, consent would be obtained, and a moderator would review the request before publication. No personal contact or identity details belong on this page.'}</p></div><div className="privacy-callout"><span className="callout-icon"><LockKeyhole /></span><div><h3>Contact details are not public</h3><p>Expressing interest would create a request for consent. The applicant chooses whether any selected contact method is shared.</p></div></div></div><aside className="detail-sidebar"><div className="detail-amount"><span>Requested amount</span><strong>{money(request.amount)}</strong><small>Illustrative amount · no live fundraising</small><div className="detail-status"><Clock3 size={15} /> {request.status === 'Published' ? 'Example story' : request.status}</div><button className="button button-primary full-button" onClick={() => onContact(request)}>Express interest <ArrowRight size={15} /></button><p className="micro-note">{apiConfigured ? 'A contact request does not disclose details before applicant consent.' : 'This is a local demo. No message is sent.'}</p></div><div className="safety-card"><ShieldCheck size={20} /><strong>Safety is part of care.</strong><p>Keep conversations respectful. Never share sensitive information until you are comfortable.</p></div></aside></div>;
}

function ContactModal({ request, onClose, onNotify, onSubmit }: { request: DemoRequest; onClose: () => void; onNotify: (message: string) => void; onSubmit: (request: DemoRequest) => void }) {
  const [sent, setSent] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="contact-title"><button className="modal-close icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button><div className="modal-icon"><MessageCircle size={22} /></div><Eyebrow>Consent comes first</Eyebrow><h2 id="contact-title">Express interest</h2><p className="modal-copy">You’re responding to <strong>{request.alias}</strong>’s illustrative request, “{request.title}”.</p><div className="consent-explainer"><LockKeyhole size={18} /><p>The applicant would need to approve a contact request before any selected details are shared. No private information is displayed on this page.</p></div>{sent ? <div className="inline-success"><CheckCircle2 size={18} /> Demo request added to the applicant workspace in this browser only. No message was sent.</div> : <><label className="field-label">A short note <span>(optional)</span><textarea rows={3} placeholder="Write a kind, respectful note…" /></label><label className="checkbox-row"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} /><span>I understand this is a demonstration. No message or contact request will be sent to a real person.</span></label><button className="button button-primary full-button" disabled={!acknowledged} onClick={() => { setSent(true); onSubmit(request); onNotify('Demo only: a local contact request was added.'); }}>Continue in demo <ArrowRight size={15} /></button></>}<button className="modal-cancel" onClick={onClose}>{sent ? 'Close' : 'Cancel'}</button></section></div>;
}

function HowItWorks() { return <div className="page-wrap section-wrap"><PageIntro eyebrow="How it works" title={<>A thoughtful path from need <em>to connection.</em></>} description="Ubuntu Aid is designed around privacy, careful review, and the applicant’s right to choose." /><div className="how-grid"><Step number="01" title="Create a request" text="Describe what support would help, choose a category, and decide what story details may appear publicly." icon={<FileText />} /><Step number="02" title="Private review" text="In a live service, identity and supporting evidence would be reviewed privately before approval. Private files never appear publicly." icon={<ShieldCheck />} /><Step number="03" title="Share anonymously" text="An approved story uses an anonymous display identity and, if chosen, only a broad regional location." icon={<LockKeyhole />} /><Step number="04" title="Connect by consent" text="A helper can express interest. The applicant chooses whether to approve contact and which details to share." icon={<HeartHandshake />} /></div><div className="demo-disclaimer"><CircleDollarSign size={18} /><span><strong>Payments are not enabled.</strong> This foundation does not collect or process donations. Direct assistance would be independently arranged, not guaranteed or held by Ubuntu Aid.</span></div><Link className="button button-primary" to="/discover">Explore illustrative examples <ArrowRight size={16} /></Link></div>; }
function About() { return <div className="page-wrap section-wrap about-page"><PageIntro eyebrow="Our mission" title={<>Humanity begins when <em>we care for one another.</em></>} description="Ubuntu Aid imagines a trusted digital community where people experiencing financial difficulty can share their challenges anonymously and connect with people willing to help." /><div className="about-split"><div className="about-statement"><HeartHandshake size={32} /><h2>Care with dignity.<br /><em>Connection by choice.</em></h2><p>Ubuntu is a reminder of our shared humanity. We believe asking for help should not mean giving up privacy, and offering help should begin with listening.</p></div><div className="about-values"><div><ShieldCheck /><span><strong>Trust is earned</strong><p>Verification and moderation belong in private, accountable processes.</p></span></div><div><LockKeyhole /><span><strong>Privacy is a promise</strong><p>Personal details stay private unless an applicant chooses to share them.</p></span></div><div><HeartHandshake /><span><strong>People come first</strong><p>Every interaction should respect the dignity and agency of the people involved.</p></span></div></div></div><div className="demo-disclaimer"><Sparkles size={17} /><span>This website is a development demonstration. It does not yet operate a real aid program or handle real applicant records.</span></div></div>; }

function Auth({ onRole, mode }: { onRole: (role: Role) => void; mode: 'login' | 'register' }) {
  const [selected, setSelected] = useState<'applicant' | 'helper'>('applicant');
  const [acknowledged, setAcknowledged] = useState(false);
  if (apiConfigured) return <ApiAuth onRole={onRole} mode={mode} />;
  return <div className="auth-wrap section-wrap"><div className="auth-card"><div className="auth-mark"><HeartHandshake size={26} /></div><Eyebrow>{mode === 'login' ? 'Welcome back' : 'Join the community'}</Eyebrow><h1>{mode === 'login' ? 'Sign in with care.' : 'Start with a little care.'}</h1><p className="auth-intro">{mode === 'login' ? 'Choose a demo experience to explore the platform.' : 'Create a demonstration profile to explore the platform.'}</p><div className="demo-auth-note"><Sparkles size={16} /><span><strong>Demo sign-in only.</strong> No account is created and no personal credentials are requested, sent, or stored.</span></div><form onSubmit={(event) => { event.preventDefault(); if (acknowledged) onRole(selected); }}><label className="field-label">Choose a demo experience<select value={selected} onChange={(event) => setSelected(event.target.value as 'applicant' | 'helper')}><option value="applicant">I’m seeking assistance</option><option value="helper">I’d like to offer help</option></select></label><label className="checkbox-row"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} /><span>I understand this is a local demonstration, not a real account.</span></label><button className="button button-primary full-button" type="submit" disabled={!acknowledged}>Continue in demo <ArrowRight size={16} /></button></form><p className="auth-switch">{mode === 'login' ? 'New to Ubuntu Aid?' : 'Already have a profile?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create a demo profile' : 'Sign in'}</Link></p><div className="admin-preview"><ShieldCheck size={15} /><span>For the separate admin interface,</span><button onClick={() => onRole('admin')}>preview admin demo</button></div></div></div>;
}

function Applicant({ requests, contactRequests, onResolveContact, onCreate }: { requests: DemoRequest[]; contactRequests: ContactRequest[]; onResolveContact: (id: string, status: ContactRequest['status'], channels?: string[]) => void; onCreate: () => void }) {
  return <div className="dashboard-wrap section-wrap"><div className="dashboard-heading"><div><Eyebrow>Applicant workspace</Eyebrow><h1>Your story, <em>your choice.</em></h1><p>Manage illustrative requests in this browser-only demo.</p></div><button className="button button-primary" onClick={onCreate}><span className="button-icon"><span>+</span></span> Start a request <ArrowRight size={15} /></button></div><div className="demo-disclaimer"><LockKeyhole size={17} /><span><strong>Demo workspace.</strong> Account verification, secure uploads, and durable storage are not connected. Do not enter real personal or medical information.</span></div><div className="dashboard-summary"><div><span className="summary-icon"><FileText /></span><span><strong>{requests.length}</strong><small>Draft examples</small></span></div><div><span className="summary-icon gold"><Clock3 /></span><span><strong>{contactRequests.filter((item) => item.status === 'Pending').length}</strong><small>Contact requests</small></span></div><div><span className="summary-icon muted"><Bell /></span><span><strong>0</strong><small>Notifications</small></span></div></div><section className="dashboard-section"><div className="dashboard-section-title"><div><Eyebrow>Contact requests</Eyebrow><h2>Choose what, if anything, to share</h2></div><span className="admin-only-badge"><LockKeyhole size={13} /> Consent required</span></div><p className="inbox-note">In this local demo, a helper’s interest appears here. You may approve selected channels or decline. No real contact values are stored, displayed, or shared.</p>{contactRequests.length ? <div className="contact-inbox">{contactRequests.map((item) => <ContactReview key={item.id} item={item} onResolve={onResolveContact} />)}</div> : <div className="empty-state compact"><span className="empty-icon"><MessageCircle /></span><h3>No contact requests</h3><p>Any interest shown from the demo helper flow would appear here for your decision.</p></div>}</section><section className="dashboard-section applicant-requests-section"><div className="dashboard-section-title"><div><Eyebrow>My requests</Eyebrow><h2>Your drafts and updates</h2></div></div>{requests.length ? <div className="table-wrap"><table><thead><tr><th>Request</th><th>Category</th><th>Status</th><th>Requested</th></tr></thead><tbody>{requests.map((request) => <tr key={request.id}><td><strong>{request.title}</strong><small>Demo · preferred contact: {request.preferredContact ?? 'not selected'}</small></td><td>{request.category}</td><td><span className="status-badge status-draft">{request.status}</span></td><td>{money(request.amount)}</td></tr>)}</tbody></table></div> : <div className="empty-state compact"><span className="empty-icon"><FileText /></span><h3>No draft examples yet</h3><p>Create an illustrative request to preview the form flow.</p><button className="button button-outline" onClick={onCreate}>Create a demo request <ArrowRight size={15} /></button></div>}</section></div>;
}

function ContactReview({ item, onResolve }: { item: ContactRequest; onResolve: (id: string, status: ContactRequest['status'], channels?: string[]) => void }) {
  const [channels, setChannels] = useState<string[]>([]);
  const toggleChannel = (channel: string) => setChannels((current) => current.includes(channel) ? current.filter((value) => value !== channel) : [...current, channel]);
  return <article className="contact-review-card"><div className="contact-review-head"><div><span className="demo-tag">Illustrative helper interest</span><h3>{item.alias} is interested in</h3><p>“{item.title}”</p></div><span className={item.status === 'Pending' ? 'status-badge status-review' : item.status === 'Approved' ? 'status-badge status-live' : 'status-badge status-draft'}>{item.status}</span></div>{item.status === 'Pending' ? <><p className="inbox-note">Choose only the contact channels you approve. Approval records a demo choice; it does not disclose a phone number or email address.</p><div className="channel-choices"><label><input type="checkbox" checked={channels.includes('Email')} onChange={() => toggleChannel('Email')} /> Email</label><label><input type="checkbox" checked={channels.includes('WhatsApp')} onChange={() => toggleChannel('WhatsApp')} /> WhatsApp</label></div><div className="contact-review-actions"><button className="button button-outline" onClick={() => onResolve(item.id, 'Declined')}>Decline request</button><button className="button button-primary" disabled={channels.length === 0} onClick={() => onResolve(item.id, 'Approved', channels)}>Approve selected channels <Check size={15} /></button></div></> : <p className="consent-result">{item.status === 'Approved' ? `You approved: ${item.sharedChannels.join(' and ')}. No actual contact values were disclosed.` : 'You declined this request. No contact details were shared.'}</p>}</article>;
}
function NewRequest({ onCreate }: { onCreate: (request: DemoRequest) => void }) {
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [category, setCategory] = useState('Education'); const [amount, setAmount] = useState(''); const [region, setRegion] = useState(''); const [preferredContact, setPreferredContact] = useState('Internal messaging'); const [error, setError] = useState('');
  const submit = (event: FormEvent) => { event.preventDefault(); if (title.trim().length < 5 || description.trim().length < 20 || Number(amount) < 1) { setError('Add a title (5+ characters), description (20+ characters), and valid amount.'); return; } onCreate({ id: `user-${Date.now()}`, category, title: title.trim(), alias: 'Anonymous Applicant', region: region.trim() ? `${region.trim()} · broad region` : 'Location not shown', amount: Number(amount), excerpt: description.trim(), preferredContact, status: 'Draft' }); };
  return <div className="form-page section-wrap"><Link className="back-link" to="/applicant">← Back to workspace</Link><PageIntro eyebrow="Applicant workspace" title={<>Prepare a request with <em>care.</em></>} description="This local form is only for previewing the experience. Do not submit real personal or sensitive information." /><div className="demo-disclaimer"><LockKeyhole size={17} /><span>Your story is not sent anywhere. This demo does not support identity checks, private document uploads, or secure submission.</span></div><form className="request-form" onSubmit={submit}><div className="form-section-title"><span>01</span><div><h2>Your request</h2><p>Tell us what kind of support could help.</p></div></div><label className="field-label">Assistance category<select value={category} onChange={(e) => setCategory(e.target.value)}>{categories.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label><label className="field-label">Story title<input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A short, clear title" maxLength={90} /></label><label className="field-label">Your story<textarea required rows={6} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the support you are seeking… (demo only)" maxLength={1600} /></label><div className="form-two-col"><label className="field-label">Requested amount (KSh)<input type="number" min="1" max="10000000" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 12000" /></label><label className="field-label">Broad region <span>(optional)</span><input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="e.g. Nairobi County" /></label></div><label className="field-label">Preferred contact method<select value={preferredContact} onChange={(e) => setPreferredContact(e.target.value)}><option>Internal messaging</option><option>Email (consent required in a live service)</option><option>WhatsApp (consent required in a live service)</option></select></label><div className="form-section-title second"><span>02</span><div><h2>Privacy and consent</h2><p>Private details should never appear on your public story.</p></div></div><div className="privacy-check-panel"><LockKeyhole size={20} /><p>In production, identity documents and contact details would be collected only through secure private flows. They are not requested or stored in this demonstration.</p></div><label className="checkbox-row"><input required type="checkbox" /><span>I understand this is a demonstration and will not enter real or sensitive information.</span></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="form-actions"><button type="button" className="button button-outline" onClick={() => window.history.back()}>Cancel</button><button type="submit" className="button button-primary">Save local draft <ArrowRight size={15} /></button></div></form></div>;
}
function Helper({ requests, saved, onSave, onContact }: { requests: DemoRequest[]; saved: string[]; onSave: (id: string) => void; onContact: (request: DemoRequest) => void }) {
  const savedRequests = requests.filter((request) => saved.includes(request.id));
  return <div className="dashboard-wrap section-wrap"><div className="dashboard-heading"><div><Eyebrow>Helper workspace</Eyebrow><h1>Offer help with <em>an open heart.</em></h1><p>Discover illustrative examples and save stories to revisit.</p></div><Link className="button button-primary" to="/discover">Explore requests <ArrowRight size={15} /></Link></div><div className="demo-disclaimer"><HeartHandshake size={17} /><span><strong>Demo workspace.</strong> Stories are synthetic, and contact requests never reach real applicants.</span></div><div className="dashboard-summary"><div><span className="summary-icon"><Bookmark /></span><span><strong>{savedRequests.length}</strong><small>Saved examples</small></span></div><div><span className="summary-icon gold"><MessageCircle /></span><span><strong>0</strong><small>Contact requests sent</small></span></div><div><span className="summary-icon muted"><CircleDollarSign /></span><span><strong>Unavailable</strong><small>Donations</small></span></div></div><section className="dashboard-section"><div className="dashboard-section-title"><div><Eyebrow>Saved requests</Eyebrow><h2>Stories you’ve bookmarked</h2></div><Link className="text-link" to="/discover">Find more <ArrowRight size={15} /></Link></div>{savedRequests.length ? <div className="request-grid">{savedRequests.map((request) => <RequestCard key={request.id} request={request} saved onSave={() => onSave(request.id)} onContact={() => onContact(request)} />)}</div> : <div className="empty-state compact"><span className="empty-icon"><Bookmark /></span><h3>Your saved list is empty</h3><p>Save an illustrative request to find it here.</p><Link className="button button-outline" to="/discover">Discover examples <ArrowRight size={15} /></Link></div>}</section></div>;
}
function Admin({ requests, onApprove }: { requests: DemoRequest[]; onApprove: (id: string) => void }) {
  const pending = requests.filter((request) => request.status !== 'Published');
  return <div className="dashboard-wrap section-wrap admin-page"><div className="admin-header"><div><Eyebrow>Restricted interface preview</Eyebrow><h1>Review with <em>responsibility.</em></h1><p>Administrative screens are visual examples only; no server authorization or real applicant records are connected.</p></div><div className="admin-shield"><ShieldCheck size={22} /><span>DEMO MODE<br /><strong>No real data</strong></span></div></div><div className="demo-disclaimer"><ShieldCheck size={17} /><span><strong>Access control is not implemented in this browser demo.</strong> Production admin actions require server-side authorization, audit logging, and private review workflows.</span></div><div className="dashboard-summary"><div><span className="summary-icon"><FileText /></span><span><strong>{requests.length}</strong><small>Illustrative requests</small></span></div><div><span className="summary-icon gold"><Clock3 /></span><span><strong>{pending.length}</strong><small>Example items to review</small></span></div><div><span className="summary-icon muted"><ShieldCheck /></span><span><strong>Not connected</strong><small>Verification queue</small></span></div></div><section className="dashboard-section"><div className="dashboard-section-title"><div><Eyebrow>Moderation preview</Eyebrow><h2>Example request review</h2></div><span className="admin-only-badge"><LockKeyhole size={13} /> Demo admin view</span></div><div className="table-wrap"><table><thead><tr><th>Request</th><th>Category</th><th>Current status</th><th>Action</th></tr></thead><tbody>{requests.map((request) => <tr key={request.id}><td><strong>{request.title}</strong><small>{request.alias} · illustrative</small></td><td>{request.category}</td><td><span className={request.status === 'Published' ? 'status-badge status-live' : 'status-badge status-review'}>{request.status}</span></td><td>{request.status === 'Published' ? <span className="table-muted">Example only</span> : <button className="small-action" onClick={() => onApprove(request.id)}><Check size={14} /> Mark reviewed</button>}</td></tr>)}</tbody></table></div></section><div className="admin-footnote"><LockKeyhole size={15} /> No identity details, contact information, or private documents are present in this demonstration.</div></div>;
}
function NotFound() { return <div className="empty-state full-page-empty"><span className="empty-icon"><LifeBuoy /></span><Eyebrow>Not found</Eyebrow><h1>This page isn’t here.</h1><p>Let’s take you back to a place where care begins.</p><Link className="button button-primary" to="/">Return home <ArrowRight size={15} /></Link></div>; }
function Footer() { return <footer className="site-footer"><div className="section-wrap footer-main"><div className="footer-brand-col"><Link to="/" className="brand footer-brand"><span className="brand-mark"><span>U</span></span><span className="brand-name">ubuntu<span>aid</span></span></Link><p>Humanity begins when we care for one another.</p><span className="footer-demo-note"><span className="demo-dot" /> Development demonstration</span></div><div className="footer-links"><div><strong>Explore</strong><Link to="/discover">Discover requests</Link><Link to="/how-it-works">How it works</Link><Link to="/about">Our mission</Link></div><div><strong>Get involved</strong><Link to="/register">Share your story</Link><Link to="/discover">Offer help</Link><Link to="/login">Sign in</Link></div><div><strong>Trust & safety</strong><Link to="/privacy">Privacy notice (draft)</Link><Link to="/faq">Frequently asked questions</Link><Link to="/terms">Terms (draft)</Link></div></div></div><div className="section-wrap footer-bottom"><span>© {new Date().getFullYear()} Ubuntu Aid · Demonstration experience</span><span>This site does not process donations or operate an aid program.</span></div></footer>; }
