// Foto da pessoa (não do personagem); sem foto, a inicial do nome.
// Decorativa: o nome sempre aparece escrito ao lado.
export function Avatar({ name, photo, large }: { name: string; photo: string; large?: boolean }) {
  return (
    <span className={`user-photo ${large ? 'large' : ''}`} aria-hidden>
      {photo ? <img src={photo} alt="" /> : name.trim()[0]?.toUpperCase()}
    </span>
  )
}
