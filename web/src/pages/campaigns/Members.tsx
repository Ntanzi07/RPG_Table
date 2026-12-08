import { UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { useMemberActions, useMembers } from '../../api/hooks'
import { Avatar } from '../../components/Avatar'
import { ErrorBox, Field, Loading } from '../../components/common'
import { useCampaignCtx } from './ctx'

// Quem está na campanha (ADR 0039). O mestre adiciona pelo nome de usuário e remove;
// quem sai leva as próprias fichas.
export function Members() {
  const { campaign, master } = useCampaignCtx()
  const { data, isLoading, error } = useMembers(campaign.id)
  const { add, remove } = useMemberActions(campaign.id)
  const [name, setName] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    add.mutate(name.trim(), { onSuccess: () => setName('') })
  }

  return (
    <section>
      <h2>Participantes</h2>
      {isLoading && <Loading />}
      <ErrorBox error={error ?? remove.error} />
      <ul className="plain member-list">
        {data?.map((m) => (
          <li key={m.id}>
            <Avatar name={m.username} photo={m.photo} crop={m.photoCrop} />
            <span>
              <strong>{m.username}</strong>
              <small className="muted">{[m.master && 'mestre', ...m.heroes].filter(Boolean).join(' · ') || 'sem herói ainda'}</small>
            </span>
            {master && !m.master && (
              <button type="button" className="ghost danger" disabled={remove.isPending} aria-label={`Remover ${m.username}`}
                onClick={() => confirm(`Remover ${m.username} de ${campaign.name}? As fichas dessa pessoa ficam fora de campanha.`) && remove.mutate(m.id)}>
                Remover
              </button>
            )}
          </li>
        ))}
      </ul>
      {master && (
        <form className="member-add" onSubmit={submit}>
          <Field label="Adicionar jogador" hint="o nome de usuário da conta; a pessoa precisa já ter se cadastrado">
            <input value={name} maxLength={32} autoComplete="off" autoCapitalize="none" spellCheck={false}
              onChange={(e) => { setName(e.target.value); add.reset() }} />
          </Field>
          <button type="submit" disabled={!name.trim() || add.isPending}><UserPlus size={16} aria-hidden />Adicionar</button>
          <ErrorBox error={add.error} />
        </form>
      )}
    </section>
  )
}
