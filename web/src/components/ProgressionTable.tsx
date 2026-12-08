import { ChevronRight } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useEntry, useProgression } from '../api/hooks'
import type { ProgFeature, Progression } from '../api/types'
import { Desc, Loading } from './common'

// Tabela nível 1–20 da classe (estilo do livro): proficiência, recursos e as
// colunas próprias da classe. Clicar num recurso abre o que ele faz logo abaixo da linha.
// Com `level` (criador de ficha), os níveis que o personagem já tem ficam acesos;
// sem ele (página da classe no compêndio), a tabela é só de consulta.
export function ProgressionTable({ cls, subclass, level }: { cls: string; subclass: string; level?: number }) {
  const { data: p, isLoading } = useProgression(cls, subclass)
  const [open, setOpen] = useState<string | null>(null) // "nível:índice" do recurso aberto
  if (isLoading) return <Loading />
  if (!p) return null

  // Espaços de magia ficam no painel da direita (ficha calculada), não aqui: 9 colunas
  // a mais estouravam a largura. Aqui só as colunas próprias da classe.
  const cols = p.columns.filter((c) => !c.key.startsWith('spell_slots_level_'))
  const span = 3 + cols.length

  return (
    <div className="progression">
      <div className="progression-head">
        <h3>Progressão — {p.name}{p.subclassName ? ` · ${p.subclassName}` : ''}</h3>
        <p className="muted">
          {level ? `Destacado: o que o personagem já tem no nível ${level}. ` : ''}
          A subclasse é escolhida no {p.subclassLevel}º nível.
        </p>
      </div>
      <div className="scroll-x">
        <table className="progression-table">
          <thead>
            <tr>
              <th className="num">Nív.</th>
              <th className="num">Prof.</th>
              <th className="features-col">Recursos</th>
              {cols.map((c) => <th key={c.key} className="num">{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {p.levels.map((lv) => {
              const openIdx = open?.startsWith(`${lv.level}:`) ? Number(open.split(':')[1]) : -1
              const feature = openIdx >= 0 ? lv.features[openIdx] : undefined
              return (
                <Fragment key={lv.level}>
                  <tr className={rowClass(lv.level, level, p)}>
                    <td className="num lvl" data-label="Nível">{lv.level}</td>
                    <td className="num prof" data-label="Prof.">+{lv.profBonus}</td>
                    <td className="features-col">
                      <FeatureList features={lv.features} level={lv.level} subclassAt={p.subclassLevel === lv.level && !p.subclass}
                        openIdx={openIdx} onToggle={(i) => setOpen(openIdx === i ? null : `${lv.level}:${i}`)} />
                    </td>
                    {cols.map((c) => <td key={c.key} className="num extra" data-label={c.label}>{lv.values[c.key] ?? '—'}</td>)}
                  </tr>
                  {feature && (
                    <tr className="progression-desc">
                      <td colSpan={span}><FeatureDesc f={feature} /></td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function rowClass(rowLevel: number, level: number | undefined, p: Progression) {
  if (level === undefined) return rowLevel === p.subclassLevel ? 'subclass-level' : ''
  return [
    rowLevel <= level ? 'have' : 'later',
    rowLevel === level ? 'current' : '',
    rowLevel === p.subclassLevel ? 'subclass-level' : '',
  ].join(' ')
}

function FeatureList({ features, level, subclassAt, openIdx, onToggle }: {
  features: ProgFeature[]; level: number; subclassAt: boolean; openIdx: number; onToggle: (i: number) => void
}) {
  if (!features.length && !subclassAt) return <span className="muted">—</span>
  return (
    <ul className="feature-list">
      {features.map((f, i) => (
        <li key={`${level}-${f.slug ?? f.name}`}>
          <button type="button" className={`feature ${openIdx === i ? 'open' : ''}`} aria-expanded={openIdx === i} onClick={() => onToggle(i)}>
            <ChevronRight size={14} aria-hidden />{f.name}
          </button>
          {f.subclass && <span className="badge">subclasse</span>}
        </li>
      ))}
      {subclassAt && <li><span className="badge">escolha da subclasse</span></li>}
    </ul>
  )
}

// SRD: descrição vem do compêndio ("features/slug"). Mesa e pacotes próprios: veio junto.
export function FeatureDesc({ f }: { f: ProgFeature }) {
  const { data, isLoading } = useEntry(f.kind || 'features', f.slug ?? '', !f.desc && !!f.slug)
  if (f.desc) return <Desc value={f.desc} />
  if (isLoading) return <Loading />
  return <Desc value={data?.data?.desc} />
}
