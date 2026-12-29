//go:build js

// Moteur de REM Montage pour le navigateur : même code que la version Windows.
package main

import (
	"encoding/json"
	"math"
	"syscall/js"
	"unsafe"

	"remmontage/moteur"
)

var niv moteur.Niveaux
var phrases []moteur.Phrase
var son []int16 // gardé le temps de la transcription, pour chercher les « euh »

func texte(v any) any { b, _ := json.Marshal(v); return string(b) }

func f32(v js.Value) []float32 {
	x := make([]float32, v.Get("length").Int())
	if len(x) > 0 {
		o := js.Global().Get("Uint8Array").New(v.Get("buffer"), v.Get("byteOffset"), v.Get("byteLength"))
		js.CopyBytesToGo(unsafe.Slice((*byte)(unsafe.Pointer(&x[0])), 4*len(x)), o)
	}
	return x
}

func versJS(x []float32) js.Value {
	o := js.Global().Get("Uint8Array").New(4 * len(x))
	if len(x) > 0 {
		js.CopyBytesToJS(o, unsafe.Slice((*byte)(unsafe.Pointer(&x[0])), 4*len(x)))
	}
	return js.Global().Get("Float32Array").New(o.Get("buffer"))
}

func main() {
	m := js.Global().Get("Object").New()
	fn := func(n string, f func(a []js.Value) any) {
		m.Set(n, js.FuncOf(func(_ js.Value, a []js.Value) any { return f(a) }))
	}
	// ecouter(pcm 16 kHz) : mesure les niveaux et rend les morceaux à transcrire.
	fn("ecouter", func(a []js.Value) any {
		p := make([]int16, a[0].Get("length").Int())
		if len(p) == 0 {
			return "[]"
		}
		js.CopyBytesToGo(unsafe.Slice((*byte)(unsafe.Pointer(&p[0])), 2*len(p)), js.Global().Get("Uint8Array").New(a[0].Get("buffer"), a[0].Get("byteOffset"), a[0].Get("byteLength")))
		niv, phrases, son = moteur.NiveauxPCM(p), nil, nil
		if len(a) > 1 && a[1].Truthy() {
			son = p
		}
		return texte(niv.Decoupes())
	})
	fn("caler", func(a []js.Value) any { return niv.Creux(a[0].Float()-0.3, a[0].Float()+0.3) })
	fn("phrases", func(a []js.Value) any {
		var d []struct {
			Debut, Fin, Avance float64
			Tokens             []string
			Temps, Surs        []float64
		}
		json.Unmarshal([]byte(a[0].String()), &d)
		var tous []moteur.Mot
		for _, c := range d {
			for _, x := range moteur.Mots(c.Tokens, c.Temps, c.Surs, c.Avance+c.Fin-c.Debut) {
				if x.Debut >= c.Avance-0.1 {
					x.Debut, x.Fin = math.Max(c.Debut, x.Debut-c.Avance+c.Debut), math.Min(c.Fin, x.Fin-c.Avance+c.Debut)
					tous = append(tous, x)
				}
			}
		}
		phrases = moteur.Phrases(moteur.Lexique(tous))
		niv.Caler(phrases)
		niv.CalerMots(phrases, son)
		son = nil
		return texte(phrases)
	})
	fn("proposer", func(a []js.Value) any {
		return texte(moteur.Proposer(phrases, a[0].Float(), a[1].String(), a[2].Int()))
	})
	// autour(durée, première phrase, dernière phrase) : le meilleur passage qui les contient.
	fn("autour", func(a []js.Value) any { return texte(moteur.Autour(phrases, a[0].Float(), a[1].Int(), a[2].Int())) })
	// monter(bruts, nets, reglages) : tableaux de sons 48 kHz, un par passage gardé.
	fn("monter", func(a []js.Value) any {
		var b, n [][]float32
		for i := 0; i < a[0].Length(); i++ {
			b, n = append(b, f32(a[0].Index(i))), append(n, f32(a[1].Index(i)))
		}
		var r moteur.Reglages
		json.Unmarshal([]byte(a[2].String()), &r)
		av, ap := moteur.Monter(b, n, r)
		o := js.Global().Get("Object").New()
		o.Set("avant", versJS(av))
		o.Set("apres", versJS(ap))
		o.Set("lufs", moteur.LUFS(ap))
		return o
	})
	js.Global().Set("moteurREM", m)
	js.Global().Call("moteurPret")
	select {}
}
