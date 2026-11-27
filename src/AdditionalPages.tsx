import { ArrowLeft, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { categories } from './data';

type PublicKind = 'categories' | 'success-stories' | 'contact' | 'faq' | 'privacy' | 'terms' | 'forgot-password' | 'verify-email' | 'identity-verification';

const publicCopy: Record<Exclude<PublicKind, 'categories' | 'faq'>, { eyebrow: string; title: string; intro: string; detail: string }> = {
  'success-stories': {
    eyebrow: 'Community stories', title: 'Honouring dignity, not inventing impact.',
    intro: 'No verified beneficiary stories are published in this development environment.',
    detail: 'Ubuntu Aid will share outcomes only with informed consent and a documented review process. There are no real people, donations, or impact figures in this demonstration.',
  },
  contact: {
    eyebrow: 'Contact', title: 'We want to hear from you.',
    intro: 'A public support inbox and response team have not yet been configured.',
    detail: 'Please do not send identity documents, medical details, financial account information, or other sensitive personal data to this demo. A verified contact channel will be published when support operations are ready.',
  },
  privacy: {
    eyebrow: 'Privacy', title: 'Privacy notice — draft, not yet effective.',
    intro: 'This website is a development demonstration and is not accepting real applicant accounts or sensitive submissions.',
    detail: 'The production notice must be completed with a Kenyan privacy professional before real personal data is collected. It will explain the data controller, lawful purposes, retention, processors, safeguards, data-subject rights, complaint channels, and cross-border transfers under applicable law, including Kenya’s Data Protection Act 2019.',
  },
  terms: {
    eyebrow: 'Terms', title: 'Terms — draft, not yet effective.',
    intro: 'No real aid service, payment service, or fundraising activity is operated by this demo.',
    detail: 'Final terms require review for the operating entity, user responsibilities, content moderation, safeguarding, direct-assistance boundaries, licensed payment arrangements, refunds, disputes, promotional eligibility, and applicable Kenyan law. Do not rely on this development page as a contract.',
  },
  'forgot-password': {
    eyebrow: 'Account recovery', title: 'Password recovery is not enabled.',
    intro: 'This demonstration does not have an account service or configured email delivery provider.',
    detail: 'No email address has been submitted or stored. Recovery will be available only after the backend and verified delivery channel are configured.',
  },
  'verify-email': {
    eyebrow: 'Email verification', title: 'Email verification is not connected.',
    intro: 'This demo cannot send or validate verification links.',
    detail: 'Do not enter a real email or verification code here. Production verification will be performed by the backend using short-lived, single-use tokens.',
  },
  'identity-verification': {
    eyebrow: 'Private verification', title: 'Identity review is not accepting submissions.',
    intro: 'No identity documents are requested, uploaded, or stored by this web demo.',
    detail: 'A production identity workflow must use private access-controlled storage, strict retention limits, trained reviewers, audit trails, and an approved lawful basis. Identity evidence must never appear on public stories.',
  },
};

export function PublicPage({ kind }: { kind: PublicKind }) {
  if (kind === 'categories') return <div className="page-wrap section-wrap"><div className="page-intro"><div className="eyebrow"><span className="eyebrow-line" />Categories</div><h1>Needs are different. <em>Care can meet them.</em></h1><p>These are the assistance categories planned for reviewed requests. Listings shown elsewhere remain synthetic examples.</p></div><div className="how-grid">{categories.slice(1).map((category, index) => <article className="request-card" key={category}><span className="category-pill">{String(index + 1).padStart(2, '0')}</span><h3>{category}</h3><p className="request-excerpt">A planned category for requests that would be reviewed privately before publication.</p></article>)}</div><div className="demo-disclaimer"><ShieldCheck size={17} /><span>Category content does not indicate that any real request is active or funded.</span></div></div>;
  if (kind === 'faq') return <div className="page-wrap section-wrap"><div className="page-intro"><div className="eyebrow"><span className="eyebrow-line" />Frequently asked questions</div><h1>Clear answers, <em>carefully given.</em></h1><p>This development experience is not yet an operating assistance or payment service.</p></div><div className="faq-list">{[
    ['Are these real applicants?', 'No. Every request currently shown is synthetic demonstration content.'],
    ['Can I submit a real request?', 'No. Do not enter real personal, identity, medical, or financial information. The request form saves illustrative data in this browser only.'],
    ['Can I donate through Ubuntu Aid?', 'No. Payments are not enabled. No donation is initiated or marked successful.'],
    ['How are contact details shared?', 'They are not collected or disclosed in this demo. The intended service requires explicit applicant approval for each selected channel.'],
    ['Is identity verification available?', 'No. Private verification storage and trained moderation are not configured.'],
  ].map(([question, answer]) => <details className="faq-item" key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></div>;

  const copy = publicCopy[kind];
  return <div className="page-wrap section-wrap"><div className="page-intro"><div className="eyebrow"><span className="eyebrow-line" />{copy.eyebrow}</div><h1>{copy.title}</h1><p>{copy.intro}</p></div><section className="privacy-callout"><span className="callout-icon"><LockKeyhole /></span><div><h3>Current service status</h3><p>{copy.detail}</p></div></section><div className="demo-disclaimer"><ShieldCheck size={17} /><span>Development environment: no real applicants, contacts, donations, or sensitive submissions.</span></div><Link className="button button-outline" to="/">Return home</Link></div>;
}

export function WorkspacePage({ area, title, description, back }: { area: 'Applicant' | 'Helper' | 'Administration'; title: string; description: string; back: string }) {
  return <div className="dashboard-wrap section-wrap"><Link className="back-link" to={back}><ArrowLeft size={15} /> Back to {area.toLowerCase()} workspace</Link><div className="dashboard-heading"><div><div className="eyebrow"><span className="eyebrow-line" />{area} workspace</div><h1>{title}</h1><p>{description}</p></div></div><div className="demo-disclaimer"><LockKeyhole size={17} /><span><strong>Demo environment only.</strong> This route is separately addressable, but server persistence and live account access are not connected here. Do not enter real personal or sensitive information.</span></div><section className="empty-state compact"><span className="empty-icon"><ShieldCheck /></span><h3>No live records available</h3><p>This section will show only data permitted for your authenticated server role after the API, database, and operational controls are configured.</p></section></div>;
}
