import { FormEvent, useEffect, useState } from 'react';
import { ArrowRight, FileText, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiLogin, apiRegister, apiRequest, type ApiUser } from './lib/api';
import { categories, type DemoRequest } from './data';

export function ApiAuth({ onRole, mode }: { onRole: (role: 'applicant' | 'helper' | 'admin') => void; mode: 'login' | 'register' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<'applicant' | 'helper'>('applicant');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [acceptedNotice, setAcceptedNotice] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!acceptedNotice) return;
    setBusy(true);
    setError('');
    try {
      const user: ApiUser = mode === 'login'
        ? await apiLogin(email.trim(), password)
        : await apiRegister(email.trim(), password, selectedRole);
      onRole(user.role);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The API request failed.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="auth-wrap section-wrap"><div className="auth-card"><div className="auth-mark"><LockKeyhole size={25} /></div><div className="eyebrow"><span className="eyebrow-line" />Backend authentication</div><h1>{mode === 'login' ? 'Sign in securely.' : 'Create an account.'}</h1><p className="auth-intro">Credentials are sent to the configured Ubuntu Aid API over HTTPS in deployment. Access and refresh tokens remain in memory only and are cleared when this page reloads.</p><div className="demo-auth-note"><ShieldCheck size={16} /><span><strong>Pre-production service.</strong> Email verification, private identity review, production privacy terms, and independent security review are not yet configured. Do not use real or sensitive applicant data.</span></div><form onSubmit={(event) => void submit(event)}>
    {mode === 'register' && <label className="field-label">Account type<select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value as 'applicant' | 'helper')}><option value="applicant">Applicant</option><option value="helper">Helper</option></select></label>}
    <label className="field-label">Email address<input autoComplete="email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <label className="field-label">Password<input autoComplete={mode === 'login' ? 'current-password' : 'new-password'} type="password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /><small>Use at least 12 characters.</small></label>
    <label className="checkbox-row"><input type="checkbox" checked={acceptedNotice} onChange={(event) => setAcceptedNotice(event.target.checked)} /><span>I understand this is a pre-production service; I will not submit identity, medical, or financial documents.</span></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary full-button" type="submit" disabled={!acceptedNotice || busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight size={15} /></button>
  </form><p className="auth-switch">{mode === 'login' ? 'New to Ubuntu Aid?' : 'Already registered?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create an account' : 'Sign in'}</Link></p>{mode === 'login' && <p className="auth-switch"><Link to="/forgot-password">Password recovery</Link> is not configured yet.</p>}</div></div>;
}

type ApplicantRequest = { id: string; title: string; status: string; amount_kes: number };
export function LiveApplicant({ onCreate }: { onCreate: () => void }) {
  const [rows, setRows] = useState<ApplicantRequest[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const load = () => {
    setBusy(true);
    setError('');
    void apiRequest<ApplicantRequest[]>('/requests/mine').then(setRows).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load requests.')).finally(() => setBusy(false));
  };
  useEffect(load, []);
  return <div className="dashboard-wrap section-wrap"><div className="dashboard-heading"><div><div className="eyebrow"><span className="eyebrow-line" />Applicant workspace</div><h1>Your story, <em>your choice.</em></h1><p>Requests shown here are loaded from your authenticated account.</p></div><button className="button button-primary" onClick={onCreate}><span className="button-icon"><span>+</span></span> Start a request <ArrowRight size={15} /></button></div><div className="demo-disclaimer"><LockKeyhole size={17} /><span><strong>Pre-production API.</strong> Private identity documents and applicant contact details are not collected by the current API implementation.</span></div><section className="dashboard-section"><div className="dashboard-section-title"><div><div className="eyebrow"><span className="eyebrow-line" />My requests</div><h2>Applications and review status</h2></div><button className="button button-outline" onClick={load}>Refresh</button></div>{busy ? <div className="empty-state compact"><span className="empty-icon"><FileText /></span><h3>Loading your requests…</h3></div> : error ? <div className="empty-state compact"><h3>Requests could not be loaded</h3><p>{error}</p><button className="button button-outline" onClick={load}>Try again</button></div> : rows.length ? <div className="table-wrap"><table><thead><tr><th>Request</th><th>Status</th><th>Requested</th></tr></thead><tbody>{rows.map((item) => <tr key={item.id}><td><strong>{item.title}</strong><small>Private to your account</small></td><td><span className="status-badge status-review">{item.status}</span></td><td>KSh {item.amount_kes.toLocaleString('en-KE')}</td></tr>)}</tbody></table></div> : <div className="empty-state compact"><span className="empty-icon"><FileText /></span><h3>No requests yet</h3><p>Your submissions will appear here after the API accepts them.</p></div>}</section></div>;
}

export function ConnectedRequestForm({ categoryIds, onCreate }: { categoryIds: Record<string, string>; onCreate: (request: DemoRequest) => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Education');
  const [amount, setAmount] = useState('');
  const [region, setRegion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const categoryId = categoryIds[category];
    if (!categoryId) { setError('The API has no matching category configured yet.'); return; }
    if (title.trim().length < 5 || description.trim().length < 20 || Number(amount) < 1) { setError('Add a title (5+ characters), description (20+ characters), and valid amount.'); return; }
    setBusy(true);
    setError('');
    try {
      await apiRequest('/requests', { method: 'POST', body: JSON.stringify({ category_id: categoryId, title: title.trim(), description: description.trim(), amount_kes: Number(amount), broad_region: region.trim() || null }) });
      onCreate({ id: 'server-submission', category, title: title.trim(), alias: 'Anonymous Applicant', region: region.trim() || 'Location not shown', amount: Number(amount), excerpt: description.trim(), status: 'Under review' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The request could not be submitted.');
    } finally { setBusy(false); }
  };
  return <div className="form-page section-wrap"><Link className="back-link" to="/applicant">← Back to workspace</Link><div className="page-intro"><div className="eyebrow"><span className="eyebrow-line" />Applicant workspace</div><h1>Prepare a request with <em>care.</em></h1><p>This form sends the request fields to the configured API. Do not include names, phone numbers, exact addresses, medical records, or identity details in the public story.</p></div><div className="demo-disclaimer"><LockKeyhole size={17} /><span>Private identity evidence and contact information are not accepted by this endpoint. Submit only non-sensitive information suitable for a reviewed anonymous story.</span></div><form className="request-form" onSubmit={(event) => void submit(event)}><label className="field-label">Assistance category<select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label><label className="field-label">Story title<input required value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} /></label><label className="field-label">Your story<textarea required rows={6} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={10000} /></label><div className="form-two-col"><label className="field-label">Requested amount (KSh)<input type="number" min="0" max="100000000" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label><label className="field-label">Broad region <span>(optional)</span><input value={region} onChange={(event) => setRegion(event.target.value)} maxLength={100} /></label></div><label className="checkbox-row"><input type="checkbox" required /><span>I confirm this story does not contain private contact details, identity numbers, precise residential address, or private documents.</span></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="form-actions"><Link className="button button-outline" to="/applicant">Cancel</Link><button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit for review'} <ArrowRight size={15} /></button></div></form></div>;
}
