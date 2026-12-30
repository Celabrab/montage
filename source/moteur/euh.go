package moteur

import (
	"math"
	"regexp"
)

var euhEcrit = regexp.MustCompile(`(?i)^[«"(]*(e+u+h+|h+e+u+h*|h+u+m+|h+m+|m+h+|m{2,})[.,…!?)»"]*$`)

const stab, long = 8.0, 0.28

type trame struct {
	db, voise float64
	bandes    [18]float64
}

// Fenêtres de 40 ms à 8 kHz, une toutes les 20 ms.
const fen8 = 320

var sinus = func() (t [36][2][fen8]float64) {
	for b := range t {
		w := 2 * math.Pi * 180 * math.Pow(3700.0/180, float64(b)/36) / 8000
		for i := 0; i < fen8; i++ {
			h := 0.5 - 0.5*math.Cos(2*math.Pi*float64(i)/fen8)
			t[b][0][i], t[b][1][i] = h*math.Cos(w*float64(i)), h*math.Sin(w*float64(i))
		}
	}
	return
}()

// analyser mesure le niveau, la régularité (voyelle tenue) et la couleur du son.
func analyser(x []int16, seuil float64) (t trame) {
	var v [fen8]float64
	e := 0.0
	for i := range v {
		v[i] = (float64(x[2*i]) + float64(x[2*i+1])) / 65536
		e += v[i] * v[i]
	}
	if t.db = db(e / fen8); t.db < seuil {
		return
	}
	for lag := 20; lag <= 115; lag++ {
		var c, a, b float64
		for i := 0; i+lag < fen8; i++ {
			c += v[i] * v[i+lag]
			a += v[i] * v[i]
			b += v[i+lag] * v[i+lag]
		}
		t.voise = math.Max(t.voise, c/(math.Sqrt(a*b)+1e-9))
	}
	if t.voise < 0.72 {
		return
	}
	moy := 0.0
	for b := range t.bandes {
		s := 0.0
		for k := 2 * b; k < 2*b+2; k++ {
			var re, im float64
			for i, y := range v {
				re += y * sinus[k][0][i]
				im += y * sinus[k][1][i]
			}
			s += re*re + im*im
		}
		t.bandes[b] = db(s / fen8)
		moy += t.bandes[b] / 18
	}
	for b := range t.bandes {
		t.bandes[b] = math.Max(-25, t.bandes[b]-moy)
	}
	return
}

func ecart(a, b trame) float64 {
	s := 0.0
	for i := range a.bandes {
		d := a.bandes[i] - b.bandes[i]
		s += d * d
	}
	return math.Sqrt(s / 18)
}

// Tenus cherche les voyelles tenues : des « euh » que le texte ne montre pas, et parfois une fin de mot qui traîne.
// Rend le début, la fin, la durée du cœur bien stable, puis le début et la fin de ce cœur.
func Tenus(pcm []int16, a, b, seuil float64) [][5]float64 {
	const pas, fen = 320, 640
	i0, i1 := max(0, int(a*16000)), min(len(pcm)-fen, int(b*16000))
	var out [][5]float64
	var t []trame
	for i := i0; i <= i1; i += pas {
		t = append(t, analyser(pcm[i:i+fen], seuil))
	}
	fini := 0
	for i := 0; i < len(t); {
		j := i
		for j < len(t) && t[j].voise > 0.72 && (j < i+3 || ecart(t[j], t[j-3]) < stab) && (j < i+8 || ecart(t[j], t[j-8]) < 1.5*stab) {
			j++
		}
		if j-i >= 8 {
			// « euhmmm » : le timbre glisse lentement. On suit la voix jusqu'où elle cesse d'être tenue.
			d, f := i, j
			for d > fini && i-d < 45 && glisse(t, d-1) {
				d--
			}
			for f < len(t) && f-j < 45 && glisse(t, f) {
				f++
			}
			t0 := float64(i0) / 16000
			out = append(out, [5]float64{t0 + float64(d)*0.02, t0 + float64(f)*0.02 + 0.02, float64(j-i)*0.02 + 0.02, t0 + float64(i)*0.02, t0 + float64(j)*0.02 + 0.02})
			j, fini = f, f
		}
		i = max(j, i+1)
	}
	return out
}

// glisse : autour de la trame j, la voix continue et sa couleur change lentement. Dans un mot, elle change vite.
func glisse(t []trame, j int) bool {
	s, c := 0.0, 0.0
	for k := j - 2; k <= j+2; k++ {
		if k < 1 || k+2 >= len(t) || t[k].voise <= 0.72 {
			continue
		}
		s += ecart(t[k-1], t[k+2])
		c++
	}
	return t[j].voise > 0.72 && c >= 3 && s/c < 8.5
}

// Bornes précise un « euh » situé à peu près par la relecture.
func (n Niveaux) Bornes(a, b float64) (float64, float64) {
	return n.creux(math.Max(0, a-0.05), a+0.25), n.creux(b-0.15, b+0.05)
}

// CalerMots place les coupes entre les mots, et ajoute les « euh » trouvés dans le son. À lancer après Caler.
// Les phrases avant « de » sont déjà prêtes : elles servent seulement de repère.
func (n Niveaux) CalerMots(ph []Phrase, de int, pcm []int16) {
	type trou struct {
		p, k int // le son tenu se place avant le mot k de la phrase p
		s    [5]float64
	}
	var tr []trou
	for i := de; i < len(ph); i++ {
		p := &ph[i]
		for k := range p.Mots {
			if euhEcrit.MatchString(p.Mots[k].Texte) {
				p.Mots[k].Euh = 1
			}
		}
		if pcm == nil {
			continue
		}
		avant := math.Max(0, p.CoupeA-1)
		if i > 0 {
			avant = math.Max(ph[i-1].CoupeB, p.CoupeA-4)
		}
		for _, s := range Tenus(pcm, avant, p.CoupeB, p.Niveau-16) {
			k := 0
			for k < len(p.Mots) && p.Mots[k].Debut < s[0]-0.12 {
				k++
			}
			// Le timbre peut glisser jusque dans le mot suivant (« euh au niveau ») : on s'arrête où le texte place ce mot.
			q := k
			for q < len(p.Mots) && p.Mots[q].Debut < s[3]+0.06 {
				q++
			}
			if q < len(p.Mots) {
				s[1] = math.Min(s[1], math.Max(s[4], p.Mots[q].Debut-0.08))
			}
			if q > k { // un mot commence déjà pendant l'« euh » : on ne dépasse pas la partie bien stable
				s[1] = math.Min(s[1], s[4])
			}
			// Dans un vrai blanc du texte, un son plus court suffit.
			trouDuTexte := k == 0 || (k < len(p.Mots) && p.Mots[k].Debut-p.Mots[k-1].Fin > 0.2 && s[0] > p.Mots[k-1].Fin-0.06)
			if d := s[2]; d < long && !(trouDuTexte && d >= 0.17) {
				continue
			}
			// Le même « euh », déjà écrit juste à côté.
			ecrit := false
			for q := max(0, k-2); q < min(len(p.Mots), k+2); q++ {
				ecrit = ecrit || (p.Mots[q].Euh == 1 && (q == k-1 || q == k || math.Abs(p.Mots[q].Debut-s[0]) < 0.6))
			}
			if ecrit {
				continue
			}
			// Un seul « euh » dont le timbre change en route : on le garde en un morceau.
			if z := len(tr) - 1; z >= 0 && tr[z].p == i && s[0]-tr[z].s[1] < 0.35 {
				if tr[z].k == k || s[0]-tr[z].s[1] < 0.06 {
					tr[z].s[1] = s[1]
					continue
				}
			}
			tr = append(tr, trou{i, k, s})
		}
	}
	for i := de; i < len(ph); i++ {
		p := &ph[i]
		deb := make([]float64, len(p.Mots)) // bords calés dans le creux le plus proche
		for k, m := range p.Mots {
			if deb[k] = p.CoupeA; k > 0 {
				deb[k] = math.Max(deb[k-1]+0.02, n.creux(math.Max(p.Mots[k-1].Debut+0.04, m.Debut-0.12), m.Debut+0.03))
			}
		}
		for k := range p.Mots {
			p.Mots[k].Debut, p.Mots[k].Fin = deb[k], p.CoupeB
			if k+1 < len(deb) {
				p.Mots[k].Fin = deb[k+1]
			}
		}
	}
	for t := len(tr) - 1; t >= 0; t-- {
		x := tr[t]
		q := &ph[x.p]
		k := x.k
		// Un « euh » est presque toujours suivi ou précédé d'un court blanc. Sinon, c'est peut-être un mot qui traîne.
		sorte := 3
		bas := func(a, b float64) bool {
			c := 0
			for j := max(0, int(a/n.win)); j < int(b/n.win) && j < len(n.db); j++ {
				if n.db[j] < q.Niveau-22 {
					c++
				}
			}
			return c >= 5
		}
		if bas(x.s[0]-0.14, x.s[0]+0.02) || bas(x.s[1]-0.02, x.s[1]+0.14) {
			sorte = 2
		}
		e := Mot{"euh", n.creux(x.s[0]-0.1, x.s[0]+0.02), n.creux(x.s[1]-0.02, x.s[1]+0.05), 1, sorte, false}
		if k > 0 {
			e.Debut = math.Max(e.Debut, q.Mots[k-1].Debut+0.05)
			q.Mots[k-1].Fin = math.Min(q.Mots[k-1].Fin, e.Debut)
		}
		if k < len(q.Mots) && k > 0 {
			q.Mots[k].Debut = math.Max(q.Mots[k].Debut, e.Fin)
		}
		q.Mots = append(q.Mots[:k], append([]Mot{e}, q.Mots[k:]...)...)
	}
}
