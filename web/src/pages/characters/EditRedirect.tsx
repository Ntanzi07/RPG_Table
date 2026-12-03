import { Navigate, useParams } from 'react-router'

// /fichas/:id/editar — o formulário livre saiu (ADR 0030): links antigos voltam para a ficha.
export function EditRedirect() {
  const { id = '' } = useParams()
  return <Navigate to={`/fichas/${id}`} replace />
}
