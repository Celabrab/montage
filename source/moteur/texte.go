// Package moteur : transcription, choix des passages et traitement du son.
// Rien ici ne dépend de l'affichage : la même partie peut servir derrière une autre page.
package moteur

import (
	_ "embed"
	"math"
	"regexp"
	"sort"
	"strings"
	"unicode"
)

//go:embed communes.txt
var communesTxt string

//go:embed lexique.txt
var lexiqueTxt string

type Mot struct {
	Texte string  `json:"t"`
	Debut float64 `json:"a"` // après calage : début de la coupe
	Fin   float64 `json:"b"`
	Sur   float64 `json:"s"`           // confiance du moteur, de 0 à 1
	Euh   int     `json:"h,omitempty"` // 1 : « euh » écrit, 2 : son tenu isolé, absent du texte ; 3 : son tenu collé à un mot
	Lex   bool    `json:"x,omitempty"` // nom rétabli par le lexique de REM
}

type Phrase struct {
	Texte string  `json:"texte"`
	Debut float64 `json:"debut"` // première syllabe
	Fin   float64 `json:"fin"`   // dernière syllabe
	// Coupes calées dans le silence le plus proche.
	CoupeA float64 `json:"coupeA"`
	CoupeB float64 `json:"coupeB"`
	Para   bool    `json:"para"` // commence un paragraphe
	Niveau float64 `json:"-"`
	Mots   []Mot   `json:"mots"`
}

// Mots assemble les morceaux de mots rendus par le modèle.
func alnum(t string) bool {
	return strings.IndexFunc(t, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }) >= 0
}

func Mots(tokens []string, temps, surs []float64, fin float64) []Mot {
	var out []Mot
	for i, t := range tokens {
		if i >= len(temps) {
			break
		}
		suiv := fin
		if i+1 < len(temps) {
			suiv = temps[i+1]
		}
		sur := 1.0
		if i < len(surs) && alnum(t) {
			sur = surs[i]
		}
		f := math.Min(temps[i]+0.24, math.Max(suiv, temps[i]+0.08))
		nouveau := strings.HasPrefix(t, " ") || strings.HasPrefix(t, "▁")
		t = strings.TrimLeft(t, " ▁")
		if nouveau || len(out) == 0 {
			out = append(out, Mot{t, temps[i], f, sur, 0, false})
			continue
		}
		d := &out[len(out)-1]
		d.Texte += t
		d.Sur = math.Min(d.Sur, sur)
		if alnum(t) {
			d.Fin = f // la ponctuation est datée trop tard : elle n'allonge pas le mot
		}
	}
	k := out[:0]
	for _, m := range out {
		if m.Texte != "" && !alnum(m.Texte) && len(k) > 0 {
			k[len(k)-1].Texte += m.Texte // un « ? » seul rejoint le mot d'avant
		} else if m.Texte != "" {
			k = append(k, m)
		}
	}
	return k
}

// ---------- lexique de REM ----------

var accents = strings.NewReplacer("à", "a", "â", "a", "ä", "a", "é", "e", "è", "e", "ê", "e", "ë", "e", "î", "i", "ï", "i",
	"ô", "o", "ö", "o", "ù", "u", "û", "u", "ü", "u", "ç", "c", "ÿ", "y", "œ", "oe", "æ", "ae")

func simple(s string) string { return accents.Replace(strings.ToLower(s)) }

var coupeUnites = regexp.MustCompile(`[\s\x{00a0}'’\-‐–]+`)
var horsMot = regexp.MustCompile(`[^a-z0-9]`)

func unites(s string) string {
	var u []string
	for _, p := range coupeUnites.Split(simple(s), -1) {
		p = horsMot.ReplaceAllString(p, "")
		switch p {
		case "":
			continue
		case "st":
			p = "saint"
		case "ste":
			p = "sainte"
		}
		u = append(u, p)
	}
	return strings.Join(u, " ")
}

var forces, exacts = map[string]string{}, map[string]string{}
var elision = regexp.MustCompile(`(?i)^((?:jusqu|lorsqu|puisqu|qu|[dlnsjmtc])['’])(.+)$`)

func init() {
	for _, l := range strings.Split(communesTxt+"\n"+lexiqueTxt, "\n") {
		l = strings.TrimSpace(l)
		if l == "" || strings.HasPrefix(l, "#") {
			continue
		}
		if a, b, ok := strings.Cut(l, "=>"); ok {
			forces[unites(a)] = strings.TrimSpace(b)
		} else if _, deja := exacts[unites(l)]; !deja {
			exacts[unites(l)] = l
		}
	}
}

// saints : « Saint-Macar » entendu pour « Saint-Macaire ». Mêmes consonnes, un seul nom possible.
var saints = map[string]string{}

func consonnes(cle string) string {
	return strings.Map(func(r rune) rune {
		if strings.ContainsRune("aeiouy", r) {
			return -1
		}
		return r
	}, cle)
}

func abs(n int) int { return max(n, -n) }

func init() {
	for k, v := range exacts {
		if strings.HasPrefix(k, "saint") && len(k) >= 10 {
			c := consonnes(k)
			if _, deja := saints[c]; deja {
				v = ""
			}
			saints[c] = v
		}
	}
}

func ponct(s string) (avant, coeur, apres string) {
	lettre := func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }
	i := strings.IndexFunc(s, lettre)
	if i < 0 {
		return s, "", ""
	}
	j := strings.LastIndexFunc(s, lettre)
	for k := range s[j:] {
		if k > 0 {
			j += k
			return s[:i], s[i:j], s[j:]
		}
	}
	return s[:i], s[i:], ""
}

// Lexique rétablit les noms de communes et de la radio, comme l'outil de montage de REM.
func Lexique(mots []Mot) []Mot {
	var out []Mot
	for i := 0; i < len(mots); {
		fait := false
		for n := min(6, len(mots)-i); n > 0 && !fait; n-- {
			var cs []string
			ok := true
			var av, ap string
			for k := 0; k < n; k++ {
				a, c, p := ponct(mots[i+k].Texte)
				if c == "" || (k > 0 && a != "") || (k < n-1 && p != "") {
					ok = false
					break
				}
				if k == 0 {
					av = a
				}
				ap = p
				cs = append(cs, c)
			}
			if !ok {
				continue
			}
			prefixes := []string{""}
			if m := elision.FindStringSubmatch(cs[0]); m != nil {
				prefixes = append(prefixes, m[1])
			}
			for _, pre := range prefixes {
				orig := strings.TrimPrefix(strings.Join(cs, " "), pre)
				cle := unites(orig)
				nv, trouve := forces[cle]
				if !trouve && strings.IndexFunc(orig, unicode.IsUpper) >= 0 {
					nv, trouve = exacts[cle]
				}
				if !trouve && strings.HasPrefix(cle, "saint") && strings.IndexFunc(orig, unicode.IsUpper) >= 0 {
					nv, trouve = saints[consonnes(cle)]
					trouve = trouve && nv != "" && abs(len(unites(nv))-len(cle)) <= 2
				}
				if trouve {
					if strings.Contains(cs[n-1], ".") && strings.HasPrefix(ap, ".") && i+n < len(mots) && strings.ToLower(mots[i+n].Texte[:1]) == mots[i+n].Texte[:1] {
						ap = ap[1:] // le point de « R.E.M. » ne finit pas la phrase
					}
					sur := 1.0
					for _, m := range mots[i : i+n] {
						sur = math.Min(sur, m.Sur)
					}
					out = append(out, Mot{av + pre + nv + ap, mots[i].Debut, mots[i+n-1].Fin, sur, 0, true})
					i += n
					fait = true
					break
				}
			}
		}
		if !fait {
			out = append(out, mots[i])
			i++
		}
	}
	return out
}

// Apprendre ajoute des expressions « entendu => corrigé », une par ligne.
func Apprendre(lignes string) {
	for _, l := range strings.Split(lignes, "\n") {
		if a, b, ok := strings.Cut(l, "=>"); ok && strings.TrimSpace(b) != "" && strings.Contains(unites(a), " ") {
			forces[unites(a)] = strings.TrimSpace(b)
		}
	}
}

// Groupe : N mots, à partir du rang I, à remplacer par T.
type Groupe struct {
	I int    `json:"i"`
	N int    `json:"n"`
	T string `json:"t"`
}

// Groupes dit quels mots d'une phrase le lexique changerait.
func Groupes(ts []string) []Groupe {
	mots := make([]Mot, len(ts))
	for i, t := range ts {
		mots[i] = Mot{Texte: t, Debut: float64(i), Fin: float64(i)}
	}
	out := []Groupe{}
	for _, m := range Lexique(mots) {
		i, n := int(m.Debut), int(m.Fin-m.Debut)+1
		if m.Lex && m.Texte != strings.Join(ts[i:i+n], " ") {
			out = append(out, Groupe{i, n, m.Texte})
		}
	}
	return out
}

// ---------- phrases ----------

var abrev = map[string]bool{"m.": true, "mm.": true, "mme.": true, "dr.": true, "st.": true, "ste.": true}

// En français, une espace précède « ? » et « ! ».
var espaces = regexp.MustCompile(`([\pL\d»”)])\s*([?!])`)

func finPhrase(s string) bool {
	s = strings.TrimRight(s, "\"»”)")
	if s == "" || abrev[strings.ToLower(s)] {
		return false
	}
	return strings.HasSuffix(s, ".") || strings.HasSuffix(s, "?") || strings.HasSuffix(s, "!") || strings.HasSuffix(s, "…")
}

// Frontieres : les instants où un fichier finit et où le suivant commence. Une phrase ou un passage ne les traverse jamais.
var Frontieres []float64

func separes(a, b float64) bool {
	for _, f := range Frontieres {
		if a <= f && b > f {
			return true
		}
	}
	return false
}

// Phrases regroupe les mots. Une phrase de plus de 12 s est ouverte à la première vraie pause.
func Phrases(mots []Mot) []Phrase {
	var out []Phrase
	var cur []Mot
	fermer := func() {
		if len(cur) == 0 {
			return
		}
		t := make([]string, len(cur))
		for i, m := range cur {
			t[i] = m.Texte
		}
		p := Phrase{Texte: espaces.ReplaceAllString(strings.Join(t, " "), "$1 $2"), Debut: cur[0].Debut, Fin: cur[len(cur)-1].Fin, Mots: cur}
		out = append(out, p)
		cur = nil
	}
	for i, m := range mots {
		cur = append(cur, m)
		pause := 9.0
		if i+1 < len(mots) {
			pause = mots[i+1].Debut - m.Fin
		}
		duree := m.Fin - cur[0].Debut
		virgule := strings.HasSuffix(m.Texte, ",")
		if finPhrase(m.Texte) || pause > 2.5 || (i+1 < len(mots) && separes((m.Debut+m.Fin)/2, (mots[i+1].Debut+mots[i+1].Fin)/2)) || (duree > 12 && (pause > 0.4 || (virgule && pause > 0.15))) || duree > 35 {
			fermer()
		}
	}
	fermer()
	Paragraphes(out)
	return out
}

// Paragraphes marque les phrases qui ouvrent un paragraphe.
func Paragraphes(out []Phrase) {
	longueur := 0
	for i := range out {
		p := &out[i]
		p.Para = false
		if i == 0 {
			p.Para = true
		} else {
			pr := out[i-1]
			silence := p.Debut - pr.Fin
			if silence > 1.2 || separes(pr.Debut, p.Fin) || strings.HasSuffix(pr.Texte, "?") || (strings.HasSuffix(p.Texte, "?") && longueur > 120) || (longueur > 260 && silence > 0.35) || longueur > 420 {
				p.Para = true
			}
		}
		if p.Para {
			longueur = 0
		}
		longueur += len(p.Texte)
	}
}

// ---------- choix des passages ----------

type Proposition struct {
	Phrases []int   `json:"phrases"`
	Debut   float64 `json:"debut"`
	Fin     float64 `json:"fin"`
	Duree   float64 `json:"duree"`
	Raisons string  `json:"raisons"`
	score   float64
}

var vides = map[string]bool{}

func init() {
	for _, m := range strings.Fields(`le la les un une des de du d l et ou mais donc or ni car que qui quoi dont a au aux en dans sur sous par pour
 avec sans ce cet cette ces c s se sa son ses mon ma mes ton ta tes notre nos votre vos leur leurs je tu il elle on nous vous ils elles j t m n y
 me te lui eux moi toi est sont etait etaient ete etre suis es sommes etes sera serait avait avoir ai as avons avez ont avais eu fait faire fais font
 faut va vais vont aller alla plus moins tres bien tout tous toute toutes pas ne non oui si comme quand alors aussi apres avant puis encore deja
 euh heu ben bah hein voila bon enfin quoi genre coup ca cela ceci la-bas ici peu peut peux peuvent chose choses truc trucs fois quelque quelques
 meme autre autres parce depuis pendant chez entre vers jusqu lorsqu puisqu qu dit dire dis petit petite grand grande vraiment justement effectivement
 beaucoup trop toujours jamais rien personne gens aujourd hui merci bonjour jour jours mettre mis voir voit vois sais sait`) {
		vides[simple(m)] = true
	}
}

var jetons = regexp.MustCompile(`[a-z0-9]+`)

func motsUtiles(s string) []string {
	var out []string
	for _, m := range jetons.FindAllString(simple(s), -1) {
		if len(m) > 2 && !vides[m] {
			out = append(out, racine(m))
		}
	}
	return out
}

// racine : début du mot, pour rapprocher « bénévole », « bénévoles » et « bénévolat ».
func racine(m string) string {
	if len(m) > 6 {
		return m[:6]
	}
	return strings.TrimRight(m, "sx")
}

var debutFaible = regexp.MustCompile(`^(et|mais|donc|alors|parce|ca|c'est|il|elle|ils|elles|lui|celui|celle|oui|non|voila|du coup|puis|enfin|bon|ben|euh|heu|ou|car|d'ailleurs|cela|ce|aussi|sinon|la|ouais|hein|et puis|qui|que|dont|y)[\s,.!?']`)
var debutArticle = regexp.MustCompile(`^la [a-z]`)
var hesit = regexp.MustCompile(`\b(euh|heu|hum|ben|bah|hein|du coup|en fait|genre|voila|quoi)\b`)
var vecu = regexp.MustCompile(`\b(je|j'|j’|on|nous|moi|mon|ma|mes|notre|nos)`)
var emotion = regexp.MustCompile(`\b(aime|adore|fier|fiere|heureu|plaisir|peur|triste|touch|emu|emotion|rire|rigol|passion|reve|incroyable|magnifi|merveill|important|souvenir|envie|difficile|dur|premiere fois|jamais|chance|besoin|espoir|colere|surpris|manque|coeur)`)
var politesse = regexp.MustCompile(`\b(bonjour|bonsoir|au revoir|merci beaucoup|merci d'avoir|bonne journee|bonne soiree|a bientot)\b`)

func question(p Phrase) bool { return strings.HasSuffix(strings.TrimRight(p.Texte, "\"» "), "?") }

// Proposer classe toutes les suites de phrases de la bonne durée et rend les meilleures, sans chevauchement.
// C'est un classement par indices (début et fin nets, thème, vécu, hésitations) : l'outil ne comprend pas le fond.
func Proposer(ph []Phrase, duree float64, angle string, nb int) []Proposition {
	return proposer(ph, duree, angle, nb, len(ph), -1)
}

// Autour rend le meilleur passage qui contient les phrases a à b.
func Autour(ph []Phrase, duree float64, a, b int) []Proposition {
	if a < 0 || b < a || b >= len(ph) {
		return nil
	}
	if o := proposer(ph, duree, "", 1, a, b); len(o) > 0 && o[0].Phrases[0] <= a && o[0].Phrases[len(o[0].Phrases)-1] >= b {
		return o
	}
	p := Proposition{Debut: ph[a].CoupeA, Fin: ph[b].CoupeB, Duree: ph[b].CoupeB - ph[a].CoupeA}
	for k := a; k <= b; k++ {
		p.Phrases = append(p.Phrases, k)
	}
	return []Proposition{p}
}

// proposer ne garde que les suites qui commencent au plus tard à la phrase iMax et finissent au plus tôt à jMin.
func proposer(ph []Phrase, duree float64, angle string, nb, iMax, jMin int) []Proposition {
	if len(ph) == 0 {
		return nil
	}
	// Poids des mots : ceux qui reviennent dans l'interview disent son sujet.
	freq := map[string]int{}
	total := 0
	utiles := make([][]string, len(ph))
	norm := make([]string, len(ph))
	for i, p := range ph {
		utiles[i] = motsUtiles(p.Texte)
		norm[i] = strings.ReplaceAll(simple(p.Texte), "’", "'")
		for _, m := range utiles[i] {
			freq[m]++
			total++
		}
	}
	theme := map[string]bool{}
	for _, m := range motsUtiles(angle) {
		theme[m] = true
	}
	var niv []float64
	for _, p := range ph {
		niv = append(niv, p.Niveau)
	}
	fort := centile(niv, 0.6)
	totalDuree := ph[len(ph)-1].Fin - ph[0].Debut

	var cands []Proposition
	for i := range ph {
		if i > iMax {
			break
		}
		for j := i; j < len(ph); j++ {
			if j > i && separes(ph[j-1].Debut, ph[j].Fin) {
				break
			}
			tout := (i == 0 || separes(ph[i-1].Debut, ph[i].Fin)) && (j == len(ph)-1 || separes(ph[j].Debut, ph[j+1].Fin))
			d := 0.0
			for k := i; k <= j; k++ {
				d += ph[k].CoupeB - ph[k].CoupeA
			}
			d = math.Min(d, ph[j].CoupeB-ph[i].CoupeA)
			if d > duree*1.25+2 {
				break
			}
			if j < jMin {
				continue
			}
			entiere := i > 0 && question(ph[i-1]) && (j+1 == len(ph) || question(ph[j+1]))
			if d < duree*0.6 && !(entiere && d > duree*0.4) && !tout {
				continue
			}
			s := -1.5 * math.Abs(math.Log(d/duree))
			var r []string
			// Début
			prem := norm[i]
			faible := debutFaible.MatchString(prem+" ") && !debutArticle.MatchString(prem)
			switch {
			case question(ph[i]) && j > i && ph[i].Fin-ph[i].Debut < 0.35*d:
				s += 1.2
				r = append(r, "commence par la question")
			case i > 0 && question(ph[i-1]):
				s += 1.4
				if faible {
					s -= 0.5
				}
				r = append(r, "réponse complète à une question")
			case faible:
				s -= 2.5
			default:
				s += 0.5
				r = append(r, "début clair")
			}
			// Fin
			if question(ph[j]) {
				s -= 6
			} else if j+1 == len(ph) || question(ph[j+1]) {
				s += 1.2
				r = append(r, "s'arrête à la fin de la réponse")
			} else if ph[j+1].Debut-ph[j].Fin > 0.6 {
				s += 0.7
				r = append(r, "finit sur une pause")
			}
			if !finPhrase(ph[j].Texte) {
				s -= 1.5
			}
			if i > 0 && !finPhrase(ph[i-1].Texte) {
				s -= 1
			}
			// Contenu
			var sujets, nmots, th, hes, vec, emo, pol float64
			vus := map[string]bool{}
			var faibles float64
			for k := i; k <= j; k++ {
				if k > i && question(ph[k]) {
					s -= 0.8
				}
				nmots += float64(len(strings.Fields(norm[k])))
				hes += float64(len(hesit.FindAllString(norm[k], -1)))
				vec += float64(len(vecu.FindAllString(norm[k], -1)))
				emo += float64(len(emotion.FindAllString(norm[k], -1)))
				pol += float64(len(politesse.FindAllString(norm[k], -1)))
				if ph[k].Niveau < fort-12 {
					faibles += ph[k].Fin - ph[k].Debut
				}
				for _, m := range utiles[k] {
					if vus[m] {
						continue
					}
					vus[m] = true
					sujets += math.Log(1 + float64(freq[m]))
					if theme[m] {
						th++
					}
				}
			}
			s += 0.8 * math.Min(2.5, sujets/math.Sqrt(nmots+1)/1.5)
			s -= math.Min(2, 18*hes/(nmots+1))
			s -= 1.5 * pol
			s -= 2 * faibles / d
			if v := vec / (nmots + 1); v > 0.04 {
				s += 0.5
				r = append(r, "parle de son vécu")
			}
			if emo > 0 {
				s += math.Min(1.2, 0.5*emo)
				r = append(r, "moment fort")
			}
			if hes == 0 && nmots > 25 {
				r = append(r, "sans hésitation")
			}
			if len(theme) > 0 {
				s += 3.5 * th / float64(len(theme))
				if th > 0 {
					r = append([]string{"parle de ton sujet"}, r...)
				}
			}
			if len(r) > 3 {
				r = r[:3]
			}
			idx := make([]int, 0, j-i+1)
			for k := i; k <= j; k++ {
				idx = append(idx, k)
			}
			cands = append(cands, Proposition{Phrases: idx, Debut: ph[i].CoupeA, Fin: ph[j].CoupeB, Duree: d, Raisons: strings.Join(r, ", "), score: s})
		}
	}
	sort.SliceStable(cands, func(a, b int) bool { return cands[a].score > cands[b].score })
	var out []Proposition
	for _, tol := range []float64{0, 0.35, 0.6} {
		for _, c := range cands {
			if len(out) == nb {
				break
			}
			ok := true
			for _, o := range out {
				inter := math.Min(c.Fin, o.Fin) - math.Max(c.Debut, o.Debut)
				if inter > tol*math.Min(c.Duree, o.Duree)+0.01 {
					ok = false
				}
			}
			if ok {
				out = append(out, c)
			}
		}
	}
	if len(out) == 0 && totalDuree > 0 { // son très court : tout garder
		var idx []int
		for i := range ph {
			idx = append(idx, i)
		}
		out = append(out, Proposition{Phrases: idx, Debut: ph[0].CoupeA, Fin: ph[len(ph)-1].CoupeB, Duree: ph[len(ph)-1].CoupeB - ph[0].CoupeA, Raisons: "tout le son"})
	}
	return out
}

func centile(v []float64, q float64) float64 {
	if len(v) == 0 {
		return 0
	}
	w := append([]float64(nil), v...)
	sort.Float64s(w)
	return w[int(q*float64(len(w)-1))]
}
