package moteur

import (
	"math"
)

const SR = 48000

// ---------- mesure du volume (norme UIT-R BS.1770, celle des radios) ----------

type biquad struct{ b0, b1, b2, a1, a2, x1, x2, y1, y2 float64 }

func (f *biquad) p(x float64) float64 {
	y := f.b0*x + f.b1*f.x1 + f.b2*f.x2 - f.a1*f.y1 - f.a2*f.y2
	f.x2, f.x1, f.y2, f.y1 = f.x1, x, f.y1, y
	return y
}

// ponderer applique le filtre « K » : l'oreille entend mal les graves.
func ponderer(x []float32) []float64 {
	a := &biquad{b0: 1.53512485958697, b1: -2.69169618940638, b2: 1.19839281085285, a1: -1.69065929318241, a2: 0.73248077421585}
	b := &biquad{b0: 1, b1: -2, b2: 1, a1: -1.99004745483398, a2: 0.99007225036621}
	y := make([]float64, len(x))
	for i, v := range x {
		y[i] = b.p(a.p(float64(v)))
	}
	return y
}

func db(e float64) float64  { return 10 * math.Log10(e+1e-14) }
func lin(d float64) float64 { return math.Pow(10, d/20) }

// energies par fenêtres de w échantillons.
func energies(y []float64, w int) []float64 {
	n := len(y) / w
	e := make([]float64, n)
	for i := range e {
		s := 0.0
		for _, v := range y[i*w : (i+1)*w] {
			s += v * v
		}
		e[i] = s / float64(w)
	}
	return e
}

// LUFS du signal, tel que deux voies identiques seront diffusées (+3 dB par rapport à une seule voie).
func LUFS(x []float32) float64 {
	e := energies(ponderer(x), SR/10)
	var bl []float64
	for i := 0; i+4 <= len(e); i++ {
		bl = append(bl, 2*(e[i]+e[i+1]+e[i+2]+e[i+3])/4)
	}
	moy := func(seuil float64) float64 {
		s, n := 0.0, 0
		for _, b := range bl {
			if -0.691+db(b) > seuil {
				s += b
				n++
			}
		}
		if n == 0 {
			return -99
		}
		return -0.691 + db(s/float64(n))
	}
	m := moy(-70)
	if m == -99 {
		return m
	}
	return moy(m - 10)
}

// ---------- coupes ----------

type Niveaux struct {
	win float64
	db  []float64
}

// NiveauxPCM : niveau par 10 ms d'un son 16 kHz.
func NiveauxPCM(pcm []int16) Niveaux {
	w := 160
	n := Niveaux{win: 0.01, db: make([]float64, len(pcm)/w)}
	for i := range n.db {
		s := 0.0
		for _, v := range pcm[i*w : (i+1)*w] {
			f := float64(v) / 32768
			s += f * f
		}
		n.db[i] = db(s / float64(w))
	}
	return n
}

// creux rend l'instant le plus calme entre a et b (moyenne sur 50 ms).
func (n Niveaux) creux(a, b float64) float64 {
	i0, i1 := max(0, int(a/n.win)), min(len(n.db)-1, int(b/n.win))
	best, bi := math.Inf(1), i0
	for i := i0; i <= i1; i++ {
		s, c := 0.0, 0
		for k := max(0, i-2); k <= min(len(n.db)-1, i+2); k++ {
			s += n.db[k]
			c++
		}
		if s /= float64(c); s < best-0.01 {
			best, bi = s, i
		}
	}
	return (float64(bi) + 0.5) * n.win
}

// Caler place chaque coupe dans le silence, juste avant ou juste après la phrase.
func (n Niveaux) Caler(ph []Phrase) {
	total := float64(len(n.db)) * n.win
	for i := range ph {
		p := &ph[i]
		avant, apres := 0.0, total
		if i > 0 {
			avant = ph[i-1].Fin
		}
		if i+1 < len(ph) {
			apres = ph[i+1].Debut
		}
		// Le modèle date les syllabes à 0,08 s près, et la dernière voyelle peut durer.
		a := math.Max(p.Debut-0.45, math.Min(avant-0.05, p.Debut-0.05))
		p.CoupeA = n.creux(math.Max(0, a), math.Max(0, p.Debut+0.02))
		b := math.Min(p.Fin+0.7, math.Max(apres+0.02, p.Fin+0.05))
		p.CoupeB = n.creux(math.Min(p.Fin-0.02, b), math.Min(total, b))
		var v []float64
		for k := int(p.Debut / n.win); k < int(p.Fin/n.win) && k < len(n.db); k++ {
			v = append(v, n.db[k])
		}
		p.Niveau = centile(v, 0.7)
	}
	for i := 1; i < len(ph); i++ { // une seule coupe entre deux phrases qui se touchent
		if ph[i].CoupeA < ph[i-1].CoupeB {
			m := n.creux(math.Min(ph[i].CoupeA, ph[i-1].CoupeB), math.Max(ph[i].CoupeA, ph[i-1].CoupeB))
			ph[i].CoupeA, ph[i-1].CoupeB = m, m
		}
	}
}

// Decoupes ouvre un long son en morceaux de 40 à 60 s, coupés dans les creux, pour la transcription.
func (n Niveaux) Decoupes() [][2]float64 {
	total := float64(len(n.db)) * n.win
	var out [][2]float64
	a := 0.0
	for total-a > 65 {
		b := n.creux(a+40, a+60)
		out = append(out, [2]float64{a, b})
		a = b
	}
	return append(out, [2]float64{a, total})
}

// ---------- traitement ----------

type Reglages struct {
	Bruit   float64 `json:"bruit"`   // jauge du filtre, 0 à 100
	Niveau  bool    `json:"niveau"`  // remonter les passages faibles
	Silence bool    `json:"silence"` // raccourcir les longs silences
}

const (
	Cible   = -16.0
	Plafond = -1.5 // crête, en dB ; laisse de la marge pour le MP3
	w20     = SR / 50
)

// Melange dose le filtre : 0 = son d'origine, 100 = tout le bruit retiré.
func Melange(brut, net []float32, jauge float64) []float32 {
	out := make([]float32, len(brut))
	g := float32(1)
	if jauge >= 99 {
		g = 0
	} else if jauge > 0 {
		g = float32(lin(-0.3 * jauge)) // 25 -> 7,5 dB de bruit en moins ; 50 -> 15 dB
	}
	for i := range out {
		n := brut[i]
		if i < len(net) {
			n = net[i]
		}
		out[i] = n + g*(brut[i]-n)
	}
	return out
}

// Parole repère les fenêtres de 20 ms où quelqu'un parle, sur le son nettoyé : un souffle ou un moteur ne compte pas.
func Parole(net []float32) []bool {
	e := energies(ponderer(net), w20)
	d := make([]float64, len(e))
	for i := range e {
		d[i] = db(e[i])
	}
	voix := make([]bool, len(d))
	// Référence locale (3 s de chaque côté) : une question posée loin du micro est reconnue aussi.
	glob := centile(d, 0.8)
	for i := range d {
		a, b := max(0, i-150), min(len(d), i+150)
		ref := math.Max(centile(d[a:b], 0.8), glob-25)
		voix[i] = d[i] > ref-18
	}
	return lisser(voix)
}

func lisser(v []bool) []bool {
	// Retire les éclats de moins de 60 ms, puis élargit de 60 ms de chaque côté.
	out := make([]bool, len(v))
	for i := 0; i < len(v); {
		j := i
		for j < len(v) && v[j] == v[i] {
			j++
		}
		if v[i] && j-i >= 3 {
			for k := max(0, i-3); k < min(len(v), j+3); k++ {
				out[k] = true
			}
		}
		i = j
	}
	return out
}

// Niveler donne à chaque bout de phrase son propre réglage de volume.
//   - Un pic isolé n'entre pas dans la mesure : elle prend le niveau courant de la voix.
//   - Un bruit bref plus fort que la voix est rabaissé seul.
//   - Dans les silences, le volume suit le plus bas des deux voisins : le fond ne monte pas.
func Niveler(x []float32, voix []bool) []float32 {
	e := energies(ponderer(x), w20)
	n := min(len(e), len(voix))
	if n == 0 {
		return x
	}
	d := make([]float64, n)
	var fond []float64
	for i := range d {
		d[i] = db(e[i])
		if !voix[i] {
			fond = append(fond, d[i])
		}
	}
	type bout struct {
		a, b int
		niv  float64
	}
	var bouts []bout
	mesure := func(a, b int) float64 { // niveau courant : entre le 40e et le 85e centile
		lo, hi := centile(d[a:b], 0.40), centile(d[a:b], 0.85)
		s, c := 0.0, 0
		for _, v := range d[a:b] {
			if v >= lo && v <= hi {
				s += math.Pow(10, v/10)
				c++
			}
		}
		return db(s / float64(max(1, c)))
	}
	for i := 0; i < n; {
		if !voix[i] {
			i++
			continue
		}
		j := i
		for j < n && voix[j] {
			j++
		}
		// Une longue prise de parole est ouverte tous les 2 s environ, au creux.
		for j-i > 150 {
			c := i + 75
			for k := i + 75; k < i+125; k++ {
				if d[k] < d[c] {
					c = k
				}
			}
			bouts = append(bouts, bout{i, c, mesure(i, c)})
			i = c
		}
		bouts = append(bouts, bout{i, j, mesure(i, j)})
		i = j
	}
	if len(bouts) == 0 {
		return x
	}
	const cible = -21.0 // niveau de travail ; le volume final est réglé après
	bas := -90.0
	if len(fond) > 10 {
		bas = centile(fond, 0.5)
	}
	gmax := math.Max(0, math.Min(26, cible-13-bas)) // le fond reste au moins 14 dB sous la voix
	g := make([]float64, len(bouts))
	for i, b := range bouts {
		g[i] = math.Max(-15, math.Min(gmax, cible-b.niv))
	}
	// Un mot isolé très court suit ses voisins : sa mesure n'est pas fiable.
	for i, b := range bouts {
		if b.b-b.a < 20 && len(bouts) > 1 {
			v, c := 0.0, 0.0
			if i > 0 {
				v += g[i-1]
				c++
			}
			if i+1 < len(bouts) {
				v += g[i+1]
				c++
			}
			g[i] = math.Min((g[i]+v/c)/2+3, gmax)
		}
	}
	courbe := make([]float64, n)
	for i := range courbe {
		courbe[i] = math.NaN()
	}
	for i, b := range bouts {
		for k := b.a; k < b.b; k++ {
			courbe[k] = g[i]
			// Éclat bref (rire, choc, éternuement) : plus de 9 dB au-dessus de la voix, ramené à +6.
			if ex := d[k] - b.niv; ex > 9 {
				courbe[k] -= ex - 6
			}
		}
		if i == 0 {
			for k := 0; k < b.a; k++ {
				courbe[k] = math.Min(g[0], 6)
			}
		}
		fin, suiv := n, g[i]
		if i+1 < len(bouts) {
			fin, suiv = bouts[i+1].a, g[i+1]
		}
		for k := b.b; k < fin; k++ {
			courbe[k] = math.Min(g[i], suiv)
			if d[k]+courbe[k] > cible+3 { // porte qui claque entre deux phrases
				courbe[k] = cible + 3 - d[k]
			}
		}
	}
	// Montée douce (100 ms), descente plus rapide (40 ms), et on anticipe.
	lisse := func(rayon int, src []float64) []float64 {
		o := make([]float64, n)
		for i := range o {
			s, c := 0.0, 0.0
			for k := max(0, i-rayon); k <= min(n-1, i+rayon); k++ {
				p := 1 - math.Abs(float64(k-i))/float64(rayon+1)
				s += p * src[k]
				c += p
			}
			o[i] = s / c
		}
		return o
	}
	mini := make([]float64, n)
	for i := range mini {
		mini[i] = courbe[i]
		for k := max(0, i-1); k <= min(n-1, i+1); k++ {
			mini[i] = math.Min(mini[i], courbe[k])
		}
	}
	c := lisse(4, mini)
	out := make([]float32, len(x))
	for i, v := range x {
		p := float64(i)/w20 - 0.5
		k := int(math.Floor(p))
		f := p - float64(k)
		a, b := c[min(max(k, 0), n-1)], c[min(max(k+1, 0), n-1)]
		out[i] = v * float32(lin(a+(b-a)*f))
	}
	return out
}

// interp : valeurs intermédiaires à 1/4, 1/2 et 3/4 entre deux points (sinus cardinal fenêtré).
var interp = func() (f [3][16]float64) {
	for j := range f {
		d := float64(j+1) / 4
		for k := range f[j] {
			t := float64(k-7) - d
			f[j][k] = math.Sin(math.Pi*t) / (math.Pi * t) * (0.5 + 0.5*math.Cos(math.Pi*t/8.5))
		}
	}
	return
}()

// Limiter empêche toute saturation : seules les crêtes sont baissées, avec 5 ms d'avance.
func Limiter(x []float32, plafond float64) []float32 {
	p := lin(plafond)
	const av = SR / 200
	n := len(x)
	besoin := make([]float64, n)
	for i := range x {
		a := math.Abs(float64(x[i]))
		if a > 0.4*p && i >= 8 && i+9 < n { // crête possible entre deux points
			for _, f := range interp {
				v := 0.0
				for k := range f {
					v += f[k] * float64(x[i-7+k])
				}
				a = math.Max(a, math.Abs(v))
			}
		}
		besoin[i] = 1
		if a > p {
			besoin[i] = p / a
		}
	}
	// Minimum glissant sur 2*av+1 points (file monotone).
	mg := make([]float64, n)
	var file []int
	for i := 0; i < n+av; i++ {
		if i < n {
			for len(file) > 0 && besoin[file[len(file)-1]] >= besoin[i] {
				file = file[:len(file)-1]
			}
			file = append(file, i)
		}
		if c := i - av; c >= 0 {
			for file[0] < c-av {
				file = file[1:]
			}
			mg[c] = besoin[file[0]]
		}
	}
	// Relâchement de 80 ms, puis moyenne courte.
	rel := math.Exp(-1.0 / (0.08 * SR))
	g := 1.0
	for i := range mg {
		if mg[i] < g {
			g = mg[i]
		} else {
			g = mg[i] + (g-mg[i])*rel
		}
		mg[i] = g
	}
	out := make([]float32, n)
	s, c := 0.0, 0
	for i := 0; i < min(av/2, n); i++ {
		s += mg[i]
		c++
	}
	for i := range out {
		if j := i + av/2; j < n {
			s += mg[j]
			c++
		}
		if j := i - av/2 - 1; j >= 0 {
			s -= mg[j]
			c--
		}
		v := float64(x[i]) * s / float64(c)
		out[i] = float32(math.Max(-1, math.Min(1, v)))
	}
	return out
}

// Finir règle le volume final à -16 LUFS sans saturer.
func Finir(x []float32) []float32 {
	out := x
	g := 0.0
	for t := 0; t < 3; t++ { // la limite de crête baisse un peu le volume : on corrige
		l := LUFS(out)
		if l < -90 {
			return x
		}
		g += Cible - l
		if math.Abs(Cible-l) < 0.1 && t > 0 {
			break
		}
		y := make([]float32, len(x))
		k := float32(lin(g))
		for i := range x {
			y[i] = x[i] * k
		}
		out = Limiter(y, Plafond)
	}
	return out
}

// Silences : morceaux à garder quand on raccourcit les blancs (réglage « normal » de REM :
// au-delà de 0,52 s entendues, la pause est ramenée à 0,37 s).
func Silences(voix []bool, n int) [][2]int {
	const maxi, garde = 20, 13 // fenêtres de 20 ms, marges de la voix en plus
	var out [][2]int
	debut := 0
	prem, der := -1, -1
	for i, v := range voix {
		if v {
			if prem < 0 {
				prem = i
			}
			der = i
		}
	}
	for i := prem; i >= 0 && i < der; {
		if voix[i] {
			i++
			continue
		}
		j := i
		for j < der && !voix[j] {
			j++
		}
		if j-i > maxi {
			a, b := (i+garde/2)*w20, (j-(garde-garde/2))*w20
			out = append(out, [2]int{debut, a})
			debut = b
		}
		i = j
	}
	return append(out, [2]int{debut, n})
}

// Enchainer colle des morceaux avec un fondu de 25 ms, pour éviter tout « clic ».
func Enchainer(m [][]float32) []float32 {
	const xf = SR / 40
	var out []float32
	for i, p := range m {
		if len(p) == 0 {
			continue
		}
		if i == 0 || len(out) == 0 {
			out = append(out, p...)
			continue
		}
		n := min(xf, len(out), len(p))
		b := len(out) - n
		for k := 0; k < n; k++ {
			t := float32(k+1) / float32(n+1)
			out[b+k] = out[b+k]*(1-t) + p[k]*t
		}
		out = append(out, p[n:]...)
	}
	return out
}

func Fondus(x []float32) {
	a, b := min(SR/50, len(x)), min(SR*15/100, len(x))
	for i := 0; i < a; i++ {
		x[i] *= float32(i) / float32(a)
	}
	for i := 0; i < b; i++ {
		x[len(x)-1-i] *= float32(i) / float32(b)
	}
}

// Monter fabrique les deux versions à comparer : « avant » (juste coupé) et « après » (traité).
// morceaux : pour chaque passage gardé, le son brut et le son nettoyé, de même longueur.
func Monter(bruts, nets [][]float32, r Reglages) (avant, apres []float32) {
	b, n := Enchainer(bruts), Enchainer(nets)
	voix := Parole(n)
	y := Melange(b, n, r.Bruit)
	if r.Niveau {
		y = Niveler(y, voix)
	}
	avant = b
	if r.Silence {
		var pa, pb [][]float32
		for _, s := range Silences(voix, len(y)) {
			pa = append(pa, b[s[0]:s[1]])
			pb = append(pb, y[s[0]:s[1]])
		}
		avant, y = Enchainer(pa), Enchainer(pb)
	}
	apres = Finir(y)
	avant = append([]float32(nil), avant...)
	Fondus(avant)
	Fondus(apres)
	return
}

// Creux : même recherche, ouverte aux coupes faites à la main.
func (n Niveaux) Creux(a, b float64) float64 {
	if len(n.db) == 0 {
		return (a + b) / 2
	}
	return n.creux(math.Max(0, a), b)
}
