package rules

// Subir de nível pelo painel do mestre: a classe ganha +1 nível na hora. Os PV
// máximos sobem sozinhos (o motor recalcula pela média); o que é ESCOLHA do
// jogador (subclasse, magias, aumento de atributo) fica avisado na ficha dele.

// LevelUpNote: o aviso que fica na sessão até o jogador dizer "entendi".
type LevelUpNote struct {
	Class string `json:"class"`
	From  int    `json:"from"` // nível total antes
	To    int    `json:"to"`   // nível total depois
}

// LevelUp devolve as classes com +1 nível em `class` ("" = a primeira) e o nível
// total novo. O nível total máximo é 20.
func LevelUp(classes []ClassLevel, class string) ([]ClassLevel, int, error) {
	if len(classes) == 0 {
		return nil, 0, bad("a ficha não tem classe")
	}
	total := 0
	for _, c := range classes {
		total += c.Level
	}
	if total >= 20 {
		return nil, 0, bad("o personagem já está no nível 20")
	}
	out := make([]ClassLevel, len(classes))
	copy(out, classes)
	i := 0
	if class != "" {
		i = -1
		for j, c := range out {
			if c.Class == class {
				i = j
			}
		}
		if i < 0 {
			return nil, 0, bad("o personagem não tem a classe %q", class)
		}
	}
	out[i].Level++
	return out, total + 1, nil
}
