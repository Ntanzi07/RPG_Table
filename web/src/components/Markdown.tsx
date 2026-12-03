import ReactMarkdown from 'react-markdown'
import { Link } from 'react-router'

import { useWorld } from '../api/hooks'
import { slugify } from '../lib/slug'
import { entryPath } from '../pages/world/kinds'

// Texto do Mundo em Markdown, com links de wiki: [[Cidadela de Vorn]] ou
// [[cidadela-de-vorn|a cidadela]]. O react-markdown NÃO interpreta HTML cru
// do texto → sem risco de XSS mesmo com texto livre.
//
// O link só vira link se a entrada existe PARA QUEM ESTÁ LENDO (a lista do
// servidor já vem filtrada): jogador vê texto puro onde o alvo é segredo.
// campaign: de qual campanha são os links (ADR 0029).
export function Markdown({ text, campaign }: { text: string; campaign: string }) {
  const { data } = useWorld({ campaign })
  const bySlug = new Map<string, string>()
  for (const e of data ?? []) {
    bySlug.set(e.slug, e.slug)
    bySlug.set(slugify(e.title), e.slug) // renomeou? o link pelo título novo também vale
  }
  const md = text.replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_m, target: string, label?: string) => {
    const shown = (label || target).trim().replace(/[[\]]/g, '')
    const slug = bySlug.get(slugify(target.trim()))
    return slug ? `[${shown}](${entryPath(campaign, slug)})` : shown
  })
  return (
    <div className="markdown">
      <ReactMarkdown
        components={{
          a: ({ href, children }) =>
            href?.startsWith('/') ? <Link to={href}>{children}</Link> : <a href={href} target="_blank" rel="noreferrer">{children}</a>,
        }}>
        {md}
      </ReactMarkdown>
    </div>
  )
}
