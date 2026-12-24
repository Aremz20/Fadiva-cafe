/**
 * Plain, readable emails. One layout: a heading, short paragraphs, an optional
 * button, an optional table. Everything that comes from a person is escaped.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export interface EmailContent {
  heading: string;
  paragraphs: string[];
  rows?: [label: string, value: string][];
  button?: { label: string; url: string };
  footer?: string;
}

export function renderEmail(content: EmailContent): { text: string; html: string } {
  const { heading, paragraphs, rows = [], button, footer } = content;

  const text = [
    heading,
    '',
    ...paragraphs.flatMap((p) => [p, '']),
    ...(rows.length ? [...rows.map(([l, v]) => `${l}: ${v}`), ''] : []),
    ...(button ? [`${button.label}: ${button.url}`, ''] : []),
    ...(footer ? [footer] : []),
  ]
    .join('\n')
    .trim();

  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#f6f5f3;font-family:Arial,Helvetica,sans-serif;color:#211f1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border:1px solid #dfdbd3;border-radius:8px" cellpadding="0" cellspacing="0">
<tr><td style="background:#141414;color:#fdd001;padding:18px 24px;border-radius:8px 8px 0 0;font-family:Georgia,serif;font-size:20px;letter-spacing:3px">FADIVA</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;font-weight:600">${escapeHtml(heading)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55">${escapeHtml(p)}</p>`).join('\n')}
${
  rows.length
    ? `<table role="presentation" width="100%" style="margin:4px 0 18px;font-size:14px;border-top:1px solid #dfdbd3" cellpadding="0" cellspacing="0">${rows
        .map(
          ([l, v]) =>
            `<tr><td style="padding:8px 8px 8px 0;border-bottom:1px solid #efece6;color:#6c665c">${escapeHtml(l)}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #efece6">${escapeHtml(v)}</td></tr>`,
        )
        .join('')}</table>`
    : ''
}
${
  button
    ? `<p style="margin:0 0 18px"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#fdd001;color:#14120f;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:6px">${escapeHtml(button.label)}</a></p>`
    : ''
}
${footer ? `<p style="margin:0;font-size:12px;line-height:1.5;color:#6c665c">${escapeHtml(footer)}</p>` : ''}
</td></tr></table></td></tr></table></body></html>`;

  return { text, html };
}
