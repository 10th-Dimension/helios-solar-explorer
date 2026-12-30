'use client';

import { useState } from 'react';
import {
  claimsForContext,
  claimsById,
  confidenceExplanations,
  scientificSources,
  verificationExplanations,
  type EvidenceContext,
} from './science';
import './source-inspector.css';

export type SourceInspectorProps = {
  context?: EvidenceContext;
  claimIds?: readonly string[];
  label?: string;
};

export function SourceInspector({
  context,
  claimIds,
  label = 'Sources & confidence',
}: SourceInspectorProps) {
  const [open, setOpen] = useState(false);
  const countLabel = (count: number, noun: string) =>
    `${count} ${noun}${count === 1 ? '' : 's'}`;
  const claims = claimIds
    ? claimIds.map((id) => claimsById[id]).filter(Boolean)
    : context
      ? claimsForContext(context)
      : [];
  const referenceIds = new Set(claims.flatMap((claim) => claim.sourceIds));
  return (
    <details
      className="source-inspector"
      onToggle={(event) => {
        if (event.target === event.currentTarget)
          setOpen(event.currentTarget.open);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        const root = event.currentTarget;
        const nearest =
          event.target instanceof Element
            ? event.target.closest<HTMLDetailsElement>('details[open]')
            : null;
        const disclosure =
          nearest && root.contains(nearest) ? nearest : root.open ? root : null;
        if (!disclosure) return;
        event.preventDefault();
        event.stopPropagation();
        disclosure.open = false;
        disclosure
          .querySelector<HTMLElement>(':scope > summary')
          ?.focus({ preventScroll: true });
      }}
    >
      <summary className="source-inspector-summary">
        <strong>{label}</strong>{' '}
        <span>
          {countLabel(claims.length, 'claim')} ·{' '}
          {countLabel(referenceIds.size, 'reference')}
        </span>
      </summary>
      {open && (
        <div className="source-inspector-body">
          <p className="source-inspector-intro">
            References let you inspect the evidence. Confidence describes the
            claim; verification records which checks were done and when. A
            citation does not guarantee that a value is current.
          </p>
          {!claims.length && (
            <p role="status">
              No claim mapping is available for this selection. Treat its
              scientific provenance as not yet reviewed.
            </p>
          )}
          {claims.map((claim) => (
            <article className="scientific-claim" key={claim.id}>
              <h4>{claim.title}</h4>
              <p className="scientific-claim-value">
                {claim.value === null
                  ? 'Unknown - not supplied by the included evidence'
                  : String(claim.value)}
                {claim.value !== null && claim.unit ? ' ' + claim.unit : ''}
              </p>
              <p className="claim-status">
                <span
                  className={'confidence confidence-' + claim.confidence}
                  title={confidenceExplanations[claim.confidence]}
                >
                  {claim.confidence.toUpperCase()}
                </span>{' '}
                <span
                  className={'verification verification-' + claim.verification}
                >
                  {claim.verification.replaceAll('-', ' ')}
                </span>
              </p>
              <details className="claim-source-list">
                <summary>
                  Evidence details ·{' '}
                  {countLabel(claim.sourceIds.length, 'reference')}
                </summary>
                <p>{confidenceExplanations[claim.confidence]}</p>
                <p>
                  {verificationExplanations[claim.verification]}
                  {claim.verifiedOn
                    ? ' Reviewed ' + claim.verifiedOn + '.'
                    : ''}
                </p>
                {claim.limitations.length > 0 && (
                  <ul>
                    {claim.limitations.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                )}
                <ul className="claim-reference-items">
                  {claim.sourceIds.map((id) => {
                    const source = scientificSources[id];
                    return source ? (
                      <li key={id}>
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {source.title} <span aria-hidden="true">↗</span>
                          <span className="sr-only">
                            {source.url.startsWith('/source-record/')
                              ? ' (opens in a dialog)'
                              : ' (opens in a new tab)'}
                          </span>
                        </a>
                        <p>
                          {source.organization}. {source.scope}
                        </p>
                        <dl className="source-dates">
                          <div>
                            <dt>Publication</dt>
                            <dd>{source.publishedOn ?? 'Not recorded'}</dd>
                          </div>
                          <div>
                            <dt>Observation</dt>
                            <dd>
                              {source.observedOn ??
                                'Not one dated observation / not recorded'}
                            </dd>
                          </div>
                          <div>
                            <dt>Retrieved</dt>
                            <dd>{source.retrievedOn ?? 'Not recorded'}</dd>
                          </div>
                          <div>
                            <dt>Source checked</dt>
                            <dd>
                              {source.checkedOn ??
                                'Not independently checked in this review'}
                            </dd>
                          </div>
                        </dl>
                      </li>
                    ) : (
                      <li key={id}>Missing source mapping: {id}</li>
                    );
                  })}
                </ul>
                <small className="claim-id">Claim {claim.id}</small>
              </details>
            </article>
          ))}
        </div>
      )}
    </details>
  );
}

export default SourceInspector;
